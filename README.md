# PIXTEL (`v4.4.4`)

> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile Twin-Stick PWA · Co-op Online 2–4 Người)** — Khởi hành cùng **5 Hệ Phái** với vũ khí khởi đầu đặc trưng và kỹ năng định hướng `[E]` kiểu LMHT/Tốc Chiến, kích nổ **9 Nguyên Tố (`28+1` Phản Ứng)**, săn **220 Vật Phẩm** qua **10 Bản Đồ · 8 Boss · Thánh Điện 5 Phòng**, rủ bạn bè qua **1 link `?room=CODE`** giải **6 Cơ Chế Co-op**, tùy biến **Danh Thiếp `[C]`** · **8 Bảng Tên động** · **9 Dải Lụa chạy**, và thanh tẩy **World Boss THE ERASER**.
>
> **Cam kết hình ảnh & âm thanh:** **100% Real In-Game Footage · Zero AI Art or AI Video** — toàn bộ ảnh chụp, GIF, trailer và short đều quay trực tiếp từ engine `480×270` Canvas 2D của **PIXTEL v4.4.4**, kết hợp nhạc nền & SFX tổng hợp từ chiptune 16-bit trong game.

### 🎮 **[CHƠI NGAY TRÊN CLOUDFLARE PAGES → `https://pixtel.pages.dev/`](https://pixtel.pages.dev/)** · 📖 **[BÁCH KHOA TOÀN THƯ `/wiki/`](https://pixtel.pages.dev/wiki/)**

[![PIXTEL v4.4.4](https://img.shields.io/badge/PIXTEL-v4.4.4-ffe066?style=for-the-badge)](DEV_LOG.md)
[![5 Classes](https://img.shields.io/badge/5_Classes-Knight_%C2%B7_Mage_%C2%B7_Rogue_%C2%B7_Tinker_%C2%B7_Ranger-5ef2ff?style=for-the-badge)](#5-lớp-nhân-vật-playable-classes)
[![220 Items](https://img.shields.io/badge/220_Items-4_Slots_%2B_Elemental_Arsenal-c084fc?style=for-the-badge)](#4-ô-trang-bị-potions-220-vật-phẩm--kinh-tế-vàng-v444)
[![10 Maps · 8 Bosses](https://img.shields.io/badge/10_Maps_%C2%B7_8_Bosses-Aethel--16_Open_World-ff7868?style=for-the-badge)](#10-bản-đồ-8-boss-8-cổng-niêm-phong--10-npc-vùng)
[![Co-op 2-4P](https://img.shields.io/badge/Co--op_2--4P-WebRTC_%2B_Cloud_Relay_%2B_6_Puzzles-44ee88?style=for-the-badge)](#3-trụ-cột-gameplay-co-op-đánh-quái--6-cơ-chế-giải-đố--cộng-đồng-sống-động)
[![Play Online](https://img.shields.io/badge/Play_Online-https%3A%2F%2Fpixtel.pages.dev%2F-44ee88?style=for-the-badge&logo=cloudflarepages&logoColor=white)](https://pixtel.pages.dev/)
[![Wiki /wiki/](https://img.shields.io/badge/Wiki-%2Fwiki%2F-ff9922?style=for-the-badge)](https://pixtel.pages.dev/wiki/)

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.x-646cff?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Canvas 2D](https://img.shields.io/badge/Canvas_2D-480%C3%97270_16--Bit_%2B_pixelfx_%2B_codixel-ff66d8?style=flat-square)](#kiến-trúc--cấu-trúc-dự-án)
[![Font](https://img.shields.io/badge/Font-Pixelify_Sans_%2B_Be_Vietnam_Pro_Offline-ffe066?style=flat-square)](public/licenses/Pixelify-Sans-OFL.txt)
[![License: MIT](https://img.shields.io/badge/License-MIT-7ef2ff?style=flat-square)](LICENSE)

---

## 🎬 Video & Demo Gameplay (`PIXTEL v4.4.4`)

![PIXTEL v4.4.4 Gameplay Highlight Demo (640×360, 16.0s)](docs/media/gameplay-demo.gif)

- 🎬 **[Xem / Tải Video Gameplay Demo HD (`docs/media/gameplay-demo.mp4` — 51.77s, `1280×720 HD` 30fps H.264 + `AAC 16-bit Audio`, `9.58 MB`)](docs/media/gameplay-demo.mp4)**
- 📺 **[Trailer Chính Thức 16:9 YouTube (`marketing/videos/pixtel-trailer-youtube-16x9.mp4` — 51.77s, `1280×720 HD` + `16-bit Audio`, `11.24 MB`)](marketing/videos/pixtel-trailer-youtube-16x9.mp4)**
- 🌐 **[Chơi Online Miễn Phí (`0 MB` cài đặt)](https://pixtel.pages.dev/)** · 📖 **[Tra Cứu Wiki `/wiki/`](https://pixtel.pages.dev/wiki/)** · 📰 **[Bilingual Press Kit (`marketing/PRESS_KIT.md`)](marketing/PRESS_KIT.md)** · 🚀 **[Campaign Playbook (`marketing/CAMPAIGN_PLAYBOOK.md`)](marketing/CAMPAIGN_PLAYBOOK.md)**

---

## 🔥 3 Trụ Cột Gameplay: Co-op Đánh Quái · 6 Cơ Chế Giải Đố · Cộng Đồng Sống Động

| ⚔️ Co-op 2–4P Đánh Quái & Săn Boss | 🧩 6 Cơ Chế Giải Đố & Hoạt Động 1–4P | 🌈 Cộng Đồng Sống Động & Danh Thiếp `[C]` |
| :---: | :---: | :---: |
| ![Co-op 2-4P Combat & Boss Raid](docs/media/coop-combat-boss.gif) | ![6 Party-Scaled Co-op Puzzles](docs/media/coop-puzzles.gif) | ![Living Community Hub & Calling Cards](docs/media/community-hub.gif) |
| **Hybrid PeerJS + Cloud Relay · Phản Ứng 9 Hệ · Cứu `[F]` · Clean Loot `v4.4.4`** | **`Ô Nguyên Tố` · `Mạch XOR` · `Ma Trận 3×3` · `Laser Obby` · `Giữ Căn Cứ` · `Cướp Cờ [F]`** | **Thị Trấn Đa Người · 8 Bảng Tên · 9 Dải Lụa · Chat/Emote/Ping/Voice · Escrow & Bang `[G]`** |

### 1. ⚔️ Co-op 2–4P Đánh Quái & Săn Boss (`[P]` / `?room=CODE`)
- **Mạng Lai Xuyên 4G / CG-NAT (`src/net/coopClient.ts`):** Kết hợp **PeerJS WebRTC P2P** với **Supabase Realtime Cloud Relay** (gộp gói tần suất cao `95ms`, timeout an toàn, tự đổi mã khi trùng) cùng tùy chọn **Dedicated WebSocket Server (`npm run server`)**. Mở phòng `[P]` lấy mã `4–8` ký tự hoặc gửi 1 link `?room=CODE` qua Zalo/Messenger/Discord là vào trận ngay.
- **Phối Hợp Chiến Đấu Kiểu LMHT/Tốc Chiến:** 5 Class xuất phát với vũ khí đặc trưng + bộ chiêu **`[E]` định hướng / chọn vùng** + **Lướt `[Space]` thuần hồi chiêu** (xóa hoàn toàn vòng thể lực & phạt đi chậm). Đánh chéo tạo **29 Phản Ứng 9 Nguyên Tố** (`28` cặp + *Khúc Xạ Cầu Vồng* `Prism`).
- **Hồi Sinh `[F]` & Clean Loot Curation `v4.4.4`:** Đồng đội gục (`🆘`, `20s`) được cứu dậy bằng `[F]` (`35%` HP, hồi chiêu người cứu `60s`). Chiến lợi phẩm rơi riêng (**Instanced Loot**) và được lọc sạch qua `curateMonsterKillDrops()`: tối đa `2` món/quái thường, `3` món/Mini-Boss, `5` món/Boss, tự chuyển vũ khí lệch Class hoặc quy đổi phần dư thành **Vàng (`G`)**, hiển thị **tên vật phẩm thật** + cụm đồng xu vàng.
- **Hầm Ngục Dungeon Quest & Khô Gà Shisa (`src/systems/dungeonRooms.ts`):** 5 hầm ngục với 5 độ khó (*Easy → Nightmare*), chế độ **Hardcore (1 mạng chung · `+35%` EXP & Drop)**, `+3%` EXP/bạn bè cùng phòng (tối đa `+30%`), `Desert Temple (Legacy)` ngẫu nhiên `3–7` phòng và sự kiện linh thú **`Khô Gà Shisa`** (tỷ lệ `1/3`, thưởng `+45% EXP`, `+75% Vàng`, `+2` lượt rơi đồ).

### 2. 🧩 6 Cơ Chế Giải Đố & Hoạt Động Tổ Đội Tự Co Giãn (`1–4P`)
Hệ thống **`CoopActivitySystem` (`src/systems/coopActivities.ts`)** chạy Host-authoritative, tự động căn chỉnh tọa độ thông thoáng ngoài chướng ngại vật và co giãn độ khó theo quân số đội `N = 1..4`:

| Cơ Chế | Mã Hệ Thống | Cách Phối Hợp Tổ Đội |
| :--- | :--- | :--- |
| **🔮 Ô Nguyên Tố Mở Phong Ấn** | `elemental_pads` | Cả đội (`2–4` người) đứng đồng thời lên vòng các **Ô Nguyên Tố** (`Hỏa`, `Băng`, `Lôi`, `Gió`, `Mộc`, `Sắc Độ`) để kéo tia năng lượng tụ tâm phá phong ấn vàng & mở rương báu. |
| **⚡ Giải Đố Mạch Cổ Ngữ XOR** | `logic_circuit` | Tương tác `[F]` tại `3–6` Trụ Cổ Ngữ liên kết kiểu **XOR / Lights-Out** (đảo trạng thái trụ chọn & 2 trụ kề) để thắp sáng toàn bộ dây mạch vàng. |
| **🧩 Xếp Hình Ma Trận `3×3`** | `pattern_puzzle` | Phối hợp `[F]` bật/tắt lưới `3×3` sao cho các ô tinh thể phát sáng khớp 100% với khung viền vàng mục tiêu. |
| **🏃 Vượt Chướng Ngại Vật Laser Obby** | `obby_gauntlet` | Một phần đội đứng giữ **Đệm Ngắt Gió** để chuyển tia laser pha đỏ thành **vạch xanh an toàn** cho đồng đội chạy qua hành lang chạm **Cột Đích Lăng Kính**. |
| **🏰 Giữ Căn Cứ Lăng Kính** | `hold_base` | Tập trung trong vòng bảo hộ quanh **Lõi Lăng Kính**, giữ vững lõi trước **3 đợt quái công thành** tăng dần theo quân số. |
| **🚩 Cướp & Chuyền Cờ Tinh Thể** | `capture_flag` | Đoạt **Cờ Sắc Quang** ở phía Đông, bấm **`[F]` chuyền cờ** cho đồng đội trong phạm vi `110px` và hộ tống cờ về Bệ Căn Cứ. |

### 3. 🌈 Cộng Đồng Sống Động, Danh Thiếp `[C]`, Voice `[Z]`, Escrow & Bang Hội `[G]`
- **Thị Trấn Khởi Nguyên & Gateway Cloud (`v4.4.2`):** 5 shard Aethel (`<= 50` người/shard, instance `<= 20` người/map, Overworld dùng chung không gian gặp gỡ trực tiếp, heartbeat `45s` TTL, chống đăng nhập trùng bằng `X-Session-Lease`).
- **Studio Hồ Sơ & Danh Thiếp 4 Tab (`[C]` — `src/ui/HeroProfileModal.ts`):**
  - **16 Avatar Pixel**, **`#Tagname`** (`<= 16` ký tự + `🎲 Gợi ý`), **`About Me`** (`<= 120` ký tự + `🎲 Câu chất`), **6 Phông nền Danh thiếp**, soi trực tiếp Danh Thiếp đồng đội (`🪪`).
  - **Sân khấu 60FPS xem trước:** **8 Hiệu ứng Bảng Tên động** trên đầu nhân vật (hiện `[BANG]`, `#Tagname`/`«Danh Hiệu»`, `👑` Host, `🔊` Voice, `🆘` Gục), **9 Dải Lụa / Vệt Chạy không gian thế giới** (`Dải Lụa Cầu Vồng 7 Sắc`, `Tàn Ảnh Tốc Biến`, `Khúc Nhạc Sao Băng`, `Dấu Chân Dung Nham`, `Cánh Hoa Anh Đào`, `Tia Chớp Điện Quang`, `Đàn Bướm Hư Không`...) và **4 Ấn Nổ Vinh Danh**.
  - **20 Ấn Ký Vinh Danh Sáng Tạo & Bí Mật (`src/data/achievements.ts`):** 4 chòm sao gồm cả thành tựu dị bản như *Bắt Gió Giữa Trời* (`[F]` vào không khí 7 lần), *Đi Chợ Ngắm Đồ Khi Cháy Túi* (`< 25G`), *Kiểm Định Trọng Lực Mặt Đất*, *Chạm Trán Linh Thú Kỳ Dị* (*Khô Gà Shisa* / Gacha), cho phép ghim tối đa **3 huy hiệu (`📌`)** lên Danh Thiếp.
- **Giao Tiếp Co-op Tức Thì:** Chat đa kênh (**Tổng / Thế Giới / Khu Vực / Tổ Đội / Bang Hội / Thì Thầm** + `/friends`, `/friend`, `/block`, `/trade`), **8 Emotes `[Y]`** bung bóng thoại trên đầu, **6 Tactical Pings `[T]`** (*Tập hợp*, *Tấn công*, *Giữ trụ*, *Cần cứu*, *Chia đồ*, *Cơ quan*), và **WebRTC Voice Chat `[Z]`** (Push-to-Talk, Tắt Mic/Loa, vòng sáng VAD, tương thích cả PeerJS & WS).
- **Kinh Tế Cộng Đồng & LiveOps:**
  - **Thả Quà Cho Đội (`🎁 THẢ CHO ĐỘI`):** Rơi gói đồ phát sáng cho đồng đội nhặt `[F]` với cơ chế Host-authoritative chống nhân bản 100%.
  - **Giao Dịch Escrow 2 Chiều (`/trade` / `[F]`):** Khóa `offerRevision`, ân hạn rớt mạng `30s`, tự hoàn trả khi crash.
  - **Bang Hội (`[G]`):** 4 vai trò, Kho Bang chia sẻ + hạn mức rút/ngày, 3 Nhiệm Vụ Tuần `UTC+7`, BXH Bang & nhãn `[TAG]` trên đầu.
  - **LiveOps (`[L]` / `[O]` / `[N]`):** Hòm Thư bền vững `[L]` (an toàn khi đầy túi), Điểm Danh 7 Ngày `UTC+7` `[O]` (tự chọn đồ ngày 3 & 7 + điểm danh bù), Sự Kiện Live & Gift Code `[N]`.

---

## 📸 Bộ Ảnh Chụp Thực Tế (`PIXTEL v4.4.4` — 100% Live Chromium Capture)

### Luồng Mở Đầu & Tạo Nhân Vật
| Màn hình Login (Carved-Bronze 16-bit) | Modal Tài Khoản (Cloud / Guest) | Tạo Nhân Vật & 5 Lớp Anh Hùng | Chọn Class (`SKILL [Q] PREVIEW`) |
| :---: | :---: | :---: | :---: |
| ![Màn hình Login PIXTEL v4.4.4](docs/media/login-screen.png) | ![Modal Đăng Ký & Cloud Aethel-1](docs/media/auth-modal.png) | ![Màn hình Tạo Nhân Vật 5 Class](docs/media/character-create.png) | ![Màn hình Chọn Class PIXTEL 16-bit](docs/media/class-select.png) |
| **Bầu trời phế tích vs Cột Cầu Vồng, đăng nhập & Phòng Co-op** | **Email + Username + đo độ mạnh mật khẩu & chuyển Cloud nhanh** | **Đầy đủ 5 Class gồm *Xạ Thủ Tinh Linh*, Giới tính & đặt tên** | **Xem trước Tuyệt Kỹ `[Q]` 60FPS & thông số khởi đầu chuẩn** |

### Thế Giới Mở, Co-op Boss, 6 Giải Đố & Cộng Đồng
| Sóng Khôi Phục Màu 16-Bit | Co-op 4P Đánh Boss & Hồi Sinh `[F]` | Cơ Chế Giải Đố Co-op (`Ô Nguyên Tố`) | Quảng Trường Thị Trấn Sống Động |
| :---: | :---: | :---: | :---: |
| ![Chiến đấu và Sóng Khôi Phục Màu](docs/media/combat-color-wave.png) | ![Co-op 4 Người Săn Boss Blight Prism](docs/media/coop-boss-raid.png) | ![Cơ chế giải đố Ô Nguyên Tố 4P](docs/media/coop-puzzles.png) | ![Thị Trấn Khởi Nguyên đông vui với Emotes & Chat](docs/media/community-town.png) |
| **Thắp Trụ Sắc Màu hồi sinh mảng đất xám · Bảng tên 4 thành viên** | **4 người cùng `[PRISM]` săn Rồng Blight Prism, cứu `🆘` & Loot sạch** | **Header `🔮 Ô NGUYÊN TỐ · 1/4`, tia dẫn sáng & bóng thoại gợi ý** | **Chat `[Tổ Đội]`, Emotes, Bảng Tên & Quà Đội `Cung Phản Khúc Lôi Vũ +5`** |

### Studio Danh Thiếp, Kho Đồ 4 Ô, Lò Rèn, Bản Đồ 10 Vùng & Mobile Twin-Stick
| Studio Danh Thiếp & 20 Ấn Ký `[C]` | Túi Đồ 4 Ô Trang Bị `[I]` | Ma Trận Luyện Khí (`+0 → +10`) | Bản Đồ 10 Vùng `[M]` |
| :---: | :---: | :---: | :---: |
| ![Studio Hồ Sơ và Danh Thiếp Co-op](docs/media/calling-card-studio.png) | ![Túi Đồ 4 Ô Trang Bị và Paper-Doll](docs/media/inventory.png) | ![Ma Trận Luyện Khí và Khảm 8 Sắc Tố](docs/media/prism-forge.png) | ![Bản Đồ Thế Giới 10 Khu Vực](docs/media/world-map.png) |
| **16 Avatar, `#Tagname`, `About Me`, 8 Bảng Tên, 9 Vệt Chạy & 20 Ấn Ký** | **4 ô `Vũ Khí / Mũ / Giáp / Nhẫn`, 5 danh mục, `🎁 Thả đội` & Set `(4/4)`** | **Bảo hiểm Pity, +5 Khảm 8 Sắc Tố, Đổi Mệnh & Hiến tế 3 món** | **Danh sách 10 bản đồ, theo dõi % khôi phục màu & Fast Travel** |

| Sổ Nhiệm Vụ & Biên Niên Sử `[J]` | Mobile Twin-Stick (`844×390` PWA) |
| :---: | :---: |
| ![Sổ Nhiệm Vụ và Biên Niên Sử Aethel-16](docs/media/quest-journal.png) | ![Giao Diện Mobile Twin-Stick và Kéo Ngắm E](docs/media/mobile-twin-stick.png) |
| **10 Chính Tuyến, 12 Phụ Tuyến, 3 Truy Nã, 8 Bia Ký & 6 Phim Cốt Truyện** | **Joystick Analog Trái, `🎯 TỰ NGẮM`, kéo ngắm `[E]` kiểu Tốc Chiến & HUD gọn `0px` đè** |

---

## 🌐 Chơi Ngay Trên Trình Duyệt & Mobile PWA (`https://pixtel.pages.dev/`)

- **Link Chơi Online Chính Thức (`0 MB` cài đặt):** **[https://pixtel.pages.dev/](https://pixtel.pages.dev/)** *(Bách khoa toàn thư tích hợp: **[https://pixtel.pages.dev/wiki/](https://pixtel.pages.dev/wiki/)** · GameMaster Admin: `/admin`)*
- **📱 Mobile Twin-Stick + Kéo Ngắm `[E]` Kiểu Tốc Chiến + PWA Fullscreen:**
  - Tự nhận diện màn hình cảm ứng `pointer: coarse` (hoặc bấm nút `📱` trên HUD; giữ nguyên thanh kỹ năng PC trên laptop màn hình cảm ứng).
  - **Joystick Analog trái** tự đẩy nhanh khi sát viền (không hao Thể Lực!) + cụm nút phải **`⚔ ĐÁNH`** (giữ & kéo ngắm 360°, phát sáng vàng ở khung *Just-Charge*), **`💨 LƯỚT`**, **`✦ CHIÊU [E]`** (chạm Smart-Cast hoặc **giữ & kéo ngắm hướng/vùng**, kéo lên góc trên-phải `> 110px` để hủy), **`🔥 TUYỆT [Q]`**, **`🖐 MỞ [F]`**, nút **`🎯 TỰ NGẮM / 🎯 NGẮM TAY`**, nút **`⟳ NẠP ĐẠN`** khi Xạ Thủ hết băng Nỏ, và nút tròn **`🎙`** Voice PTT khi vào Co-op.
  - **Cài như App ngang Fullscreen (`PWA`):** Android bấm **Cài đặt ứng dụng / Thêm vào MH chính**; iOS Safari bấm **Chia sẻ ➔ Thêm vào MH chính**.
- **Tài khoản Cloud & Gateway v2 (`src/net/supabaseCloudAuthApi.ts`, `supabase/functions/pixtel-api/`):** Đăng nhập bằng **Username hoặc Email** + khôi phục mật khẩu, giữ đồng bộ save & shard presence qua Supabase + Edge Function `pixtel-api`, hoặc chơi ngay bằng chế độ **Khách (Guest)** và nâng cấp lên Cloud bất kỳ lúc nào.

---

## ⚔️ 5 Lớp Nhân Vật (Playable Classes)

Nhân vật khởi tạo được **trang bị sẵn Vũ Khí khởi đầu đúng Class** cùng bộ bình thuốc cơ bản; có thể chuyển Class tại **Đài Chuyển Chức** phía Bắc Quảng Trường Thị Trấn (đồ lệch Class được tự tháo an toàn về túi). Nhịp tốc đánh tách hoàn toàn khỏi Render FPS (`src/systems/attackSpeed.ts`) và toàn bộ 5 Class sử dụng **54 Kỹ năng Vũ khí `[E]`** định hướng/chọn vùng kiểu LMHT/Tốc Chiến:

| Class | Tên Tiếng Việt | Vũ Khí Độc Quyền & Khởi Đầu | Đánh Thường (`LMB`) / Tụ Lực (`Giữ LMB`) | Kỹ Năng Vũ Khí `[E / RMB]` *(Ví dụ Khởi Đầu & Phong Cách)* | Tuyệt Kỹ `[Q]` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **PRISM KNIGHT** | Vệ Binh Lăng Kính | *Kiếm / Kích / Phủ / Chùy*<br>Khởi đầu: **Kiếm Khiên Khởi Nguyên** | **Tam Liên Trảm** (vừa bước vừa chém; N3 bổ `[Quake]` phá Giáp Trắng) / **Thánh Kiếm Phá Địa** | **Xung Kích Khiên Lăng Kính** — Lao khiên định hướng mở giao tranh, dựng hộ thuẫn 1.0s & phóng tia `[Prism]` | **Bão Kiếm Ánh Sáng** — Xoay kiếm bão cầu vồng `[Prism + Quake]` đẩy lùi & phá giáp |
| **CHROMA MAGE** | Pháp Sư Sắc Độ | *Trượng / Quyền Trượng / Pháp Điển*<br>Khởi đầu: **Trượng Tinh Thể Khởi Nguyên** | **Ngũ Sắc Luân Chuyển** (xoay 5 hệ Hỏa→Băng→Mộc→Lôi→Sắc Độ) / **Tam Nguyên Bộc Phát** (3 cầu) | **Tinh Trận Bùng Nổ** — Chiêu **chọn vùng tại con trỏ/kéo ngắm**: kéo gom, trói chân, kích nổ & tăng tốc lùi thả diều | **Mưa Thiên Thạch Thất Sắc** — Giáng 6 thiên thạch cầu vồng khôi phục màu |
| **BIT ROGUE** | Sát Thủ Điểm Ảnh | *Song Đao / Lưỡi Hái / Đoản Kiếm*<br>Khởi đầu: **Song Đao Ảnh Tốc** | **Song Đao Phong Ảnh** (siêu nhanh; N3 lốc Gió 360° khuếch tán Ấn) / **Quạt Phi Tiêu Gió** (5 phi tiêu) | **Ảnh Kích Hồi Đao** — Hit & Run: lướt chém định hướng xuyên địch, gieo Dấu Ấn Bóng Tối nổ trễ & tăng tốc chạy thoát | **Phân Thân Ảo Ảnh** — Triệu hồi phân thân đánh song hành, `+100%` tốc đánh & `+25%` Crit trong 6s |
| **PIXEL TINKER** | Kỹ Sư Mạch Sáng | *Súng Hạt / Pháo Hạt / Súng Cối*<br>Khởi đầu: **Pháo Hạt Khởi Nguyên** | **Súng Mạch Hạt** (đạn Lôi; bắn trúng Trụ để hồi máu & Overclock) / **Pháo Địa Chấn Từ Trường** | **Triển Khai Pháo Xung Kích** — **Chọn vùng** thả Pháo Tháp gây nổ EMP đẩy lùi & tự bật lùi kiểu Ziggs nếu đặt sát chân | **Drone Sắc Độ Quá Tải** — Drone xả tia `[Chroma + Volt]` & hồi máu cho bản thân lẫn Pháo Tháp |
| **CHROMA RANGER** | Xạ Thủ Tinh Linh | **8 Phân Nhánh Cung & Nỏ**<br>Khởi đầu: **Cung Gió Tinh Linh** | **Mũi Tên Tinh Linh** (thả diều mượt, tích **Chuỗi Chính Xác `0..6`**, kích **Điểm Yếu Boss**) / **Tên Xuyên Phá** | **Lộn Gió Bắn Xuyên** — Hit & Run: lộn né (*Quickstep*) đồng thời bắn mũi tên xuyên định hướng & cường hóa đòn kế | **Chromatic Hunt — Săn Mồi Sắc Độ** — Bộc phát tốc đánh, tốc chạy, chí mạng, xuyên giáp & giảm hồi Lướt |

### 🏹 Điểm Nhấn Class Mới: **CHROMA RANGER (Xạ Thủ Tinh Linh)**
- **4 Nhánh Cung Tên (`src/data/rangerPresets.ts`):** `Shortbow` (tốc bắn cực cao, kéo ngắm nhanh), `Recurve Bow` (cân bằng + bắn chùm 2 tên), `Longbow` (tầm xa `295px`, xuyên mục tiêu, sát thương cao), `Elemental Bow` (kích phản ứng 9 hệ mạnh).
- **4 Nhánh Nỏ (`[R]` Nạp Đạn):** `Light Crossbow` (4 viên, nạp `0.62s`), `Repeating Crossbow` (6 viên bắn đôi), `Heavy Crossbow` (2 viên xuyên `2` mục tiêu & `32%` xuyên giáp), `Precision Crossbow` (3 viên tỉa `+24%` Crit & `+52%` Crit DMG).
- **Cơ chế đặc trưng:** Tích **Chuỗi Chính Xác (`0..6`)**, lộn né **Quickstep** cường hóa phát bắn kế tiếp, nhấn **`[R]`** (hoặc nút `⟳ NẠP ĐẠN` trên Mobile) thay băng đạn Nỏ, và canh góc bắn **Điểm Yếu Boss** xoay vòng phát sáng kim cương để dồn sát thương chí mạng.

---

## 🗺️ 10 Bản Đồ, 8 Boss, 8 Cổng Niêm Phong & 10 NPC Vùng

Toàn bộ thế giới mở `Aethel-16` được hợp nhất trong **`MAP_CATALOG` (`src/data/maps.ts`)** gồm **10 Bản Đồ**, **8 Ấn Cổng Niêm Phong leo thang** (`PORTAL_UNLOCK_RULES` chống nhảy cóc), **Cổng Thánh Điện kiểm định chỉ số** (`town_to_dungeon`), **10 NPC Chuyên Trách Vùng** (`src/data/regionalNpcs.ts` + 3 NPC Thị trấn = **13 NPC**), **8 Thủ Lĩnh** (19 loài quái + 8 Boss dựng bằng `SkeletonRig` 4 hướng tại `codixel-enemies`), **9 Trụ Sắc Màu** và **8 Bia Ký Lịch Sử**:

| Bản Đồ (`MapId`) | Tên Khu Vực | Cấp Độ / Độ Khó | NPC Chuyên Trách | Quái Vật & Thủ Lĩnh (`Boss`) |
| :--- | :--- | :---: | :--- | :--- |
| **`town`** | **Thị Trấn Khởi Nguyên** *(+ Ngoại Vi Rừng)* | `SAFE` (`An Toàn`) | `Elian`, `Kael`, `Mira` & `Thủ Vệ Veyra` | Đài Chuyển Chức, Rương Cá Nhân, Đài Gacha, Bảng Thông Báo, 2 Bia Ký & Ngoại Vi Lv 1 (`Slime Rêu`, Mỏ Sắt) |
| **`meadow`** | **Đồng Cỏ Xám** | `LV 1–5` (`Khởi Đầu`) | `Trinh Sát Rừng Rowan` | `Slime Rêu`, `Bọ Diệp Lục`, `Xạ Thủ Gai`, `Bướm Gió Bào Tử`, Boss Phụ `Golem Rễ Cây` · **Boss: `HỘ VỆ CỔ THỤ — XING WARDEN`** (`4400 HP`) |
| **`beach`** | **Bãi Biển San Hô** *(Expansion)* | `LV 3–6` (`Khởi Đầu`) | `Ngư Dân San Hô Corin` | `Bọ Diệp Lục`, `Bướm Gió Bào Tử`, `Lăng Kính Trôi` · **Boss: `HỘ VỆ SAN HÔ — BEACH WARDEN`** (`3900 HP`) |
| **`quartz`** | **Rừng Thạch Anh** | `LV 5–10` (`Thử Thách`) | `Học Giả Pha Lê Lyra` | `Lăng Kính Trôi`, `Dơi Pha Lê`, `Cua Thạch Anh`, `Nhện Tinh Thể Tụ Điện`, Boss Phụ `Kỵ Sĩ Thạch Anh` · **Boss: `RỒNG LĂNG KÍNH — BLIGHT PRISM`** (`9400 HP`) |
| **`marsh`** | **Đầm Lầy Mù Sương** *(Expansion)* | `LV 6–9` (`Thử Thách`) | `Dược Sư Đầm Sương Vesper` | `Lăng Kính Trôi`, `Dơi Pha Lê`, `Cua Thạch Anh` · **Boss: `CỔ THỤ ĐẦM LẦY — MARSH BLIGHT`** (`7800 HP`) |
| **`amber`** | **Hầm Mỏ Hổ Phách** | `LV 10–15` (`Nguy Hiểm`) | `Thợ Đúc Hổ Phách Durgan` *(Rèn +1..+7)* | `Thằn Lằn Dung Nham`, `Hỏa Hồn Nhựa Cây`, `Lư Hỏa Hổ Phách`, Boss Phụ `Chiến Binh Hổ Phách` · **Boss: `CHÚA TỂ HỔ PHÁCH — GILDED NULL`** (`15800 HP`) |
| **`volcano`** | **Núi Lửa Tro Đỏ** *(Expansion)* | `LV 12–14` (`Tận Diệt`) | `Lửa Sư Tro Đỏ Ignis` | `Thằn Lằn Dung Nham`, `Hỏa Hồn Nhựa Cây`, `Chiến Binh Hổ Phách` · **Boss: `CHÚA TỂ TRO ĐỎ — VOLCANO NULL`** (`14000 HP`) |
| **`ice_cave`** | **Hang Băng Lam** *(Expansion)* | `LV 15–18` (`Ác Liệt`) | `Băng Tế Tư Glacia` | `Khối Lỗi Cổ Đại`, `Bóng Nhiễu`, `Hiệp Sĩ Vô Sắc`, `Kẻ Gác Cổng Hư Vô` · **Boss: `CHÚA TỂ BĂNG LAM — FROST NULL`** (`18500 HP`) |
| **`ruins`** | **Phế Tích Vô Sắc** | `LV 15–20` (`Tối Thượng`) | `Hiệp Sĩ Tàn Tích Kaelen` *(Tái Triệu Hồi Boss)* | `Khối Lỗi Cổ Đại`, `Bóng Nhiễu`, `Hiệp Sĩ Vô Sắc`, Boss Phụ `Kẻ Gác Cổng Hư Vô` & `Phán Quan Thời Không` · **World Boss: `THE ERASER — THỰC THỂ XÓA SẮC`** (`21500 HP`, 3 Phase) |
| **`dungeon_sanctum`** | **Bí Cảnh Đền Thờ Vô Sắc** | `LV 10–18` (`5 Phòng · Tầng I/II/III`) | `Quan Giám Khảo Orin` | Vượt kiểm định `Lv >= 10, ATK+MAG >= 75, DEF >= 35, MaxHP >= 480`; 5 phòng thử thách + Chúc phúc Thánh Điện + **`Gilded Null`** & **`Khô Gà Shisa`** |

- **8 Ấn Cổng Niêm Phong (`PORTAL_UNLOCK_RULES`):** `Phong Ấn I` (`town -> meadow`, Lv 2) → `II` (`meadow -> beach`, hạ *Xing Warden*, Lv 4) → `III` (`beach -> quartz`, Lv 6) → `IV` (`quartz -> marsh`, hạ *Blight Prism*, Lv 8) → `V` (`marsh -> amber`, Lv 11) → `VI` (`amber -> volcano`, hạ *Gilded Null*, Lv 13) → `VII` (`volcano -> ice_cave`, Lv 15) → `VIII` (`ice_cave -> ruins`, hạ cả 3 Boss chính, Lv 17).
- **29 Phản Ứng 9 Nguyên Tố (`src/data/elements.ts`):** Đủ 9 hệ (`Hỏa`, `Băng`, `Mộc`, `Lôi`, `Gió`, `Chấn Động`, `Hư Không`, `Sắc Độ`, `Lăng Kính`) với **28 phản ứng theo cặp** (`0.85s` ICD) cộng **Khúc Xạ Cầu Vồng (`Prism`)** kích hoạt hiệu ứng tối đa mà không xóa Ấn gốc và bắn thêm 3 tia truy kích.

---

## 🎒 4 Ô Trang Bị, Potions, 220 Vật Phẩm & Kinh Tế Vàng `v4.4.4`

- **4 Ô Trang Bị Chuẩn Carved-Bronze (`EQUIP_SLOTS`):** `Vũ Khí` *(khóa chặt 100% theo 5 Class)*, `Mũ`, `Giáp`, `Nhẫn` *(gộp toàn bộ phụ kiện & hiệu ứng cơ động endgame vào Nhẫn, xóa hoàn toàn ô Giày thừa từ `v4.3.6`)*. Túi đồ `[I]` hiển thị **7–9 cột gọn** (`40 → 80` ô theo 4 cấp Balo), 5 danh mục (`Weapons / Armors / Rings / Abilities / Cosmetics`), huy hiệu `▲` báo đồ mạnh hơn, lọc `✔ Đúng Class`, khóa cấp `LV.X`, và `🎁 THẢ CHO ĐỘI`.
- **Kho `220` Vật Phẩm (`public/data/wiki-catalog.json`):**
  - **26 Món Elemental Arsenal (`Lv.4–24` — `src/data/elementalArsenal.ts`):** Trang bị **Nguyên tố gốc (`innateElement`) ngay từ `+0`**, đủ **8 phân nhánh Cung/Nỏ + Mũ/Giáp T3 cho Xạ Thủ**, vũ khí đa hệ cho cả 5 Class, **15 nội tại chiến đấu trực tiếp** (`ItemEffectSystem.ts`) và 2 bộ 3 món có hào quang (*Bộ Hải Triều Phong Lôi*, *Bộ Cực Hàn Chân Không* — tổng cộng **9 Bộ Set**).
  - **16 Trang Bị Độc Lạ (`EXOTIC_ITEMS` `dropOnly` + 2 Exotic Xạ Thủ)** biến đổi cơ chế chiêu thức + **16 Vũ Khí Mở Rộng** + **8 Cổ Vật Ẩn (`HIDDEN_ITEMS`: `4 craft_only` + `4 boss_only`)** + **8 Trang Bị Độc Quyền Mùa Gacha**.
- **4 Nhóm Thuốc Thông Minh (`[1]..[4]`):** Máu `[1]`, **Tốc Hành `[2]`** *(làm mới tức thì hồi Lướt `[Space]` & giảm `1.5s–2.5s` hồi chiêu `[E]`)*, Cường Công `[3]`, Hộ Thuẫn / Dầu Phủ Quang Phổ `[4]` (+ *Bùa Hộ Mệnh Bất Diệt* & *Thẻ Đổi Tên* `500G`).
- **Clean Monster-Kill Loot Curation (`v4.4.4` — `curateMonsterKillDrops()`):**
  - Rút gọn bảng rơi quái thường còn `4–7` mục trọng tâm và Boss còn `2–3` món bảo đảm biểu tượng (`0` trang bị T2–T5 bị mồ côi trên cả `95` bảng `map-drops`).
  - Giới hạn sạch khi hạ quái: tối đa **`2` món/quái thường**, **`3` món/Mini-Boss**, **`5` món/Boss** — tự động chuyển vũ khí thường khác hệ sang đúng Class đang chơi (hoặc quy đổi phần dư thành Vàng), hiện **tên vật phẩm thật** + cụm đồng xu vàng xếp tầng.
- **Hệ Sinh Thái Vàng (`G`) `v4.4.4`:**
  - Tăng **`+35–45%` Vàng** rơi từ toàn bộ 27 quái & Boss.
  - **Thương Nhân Mira (`DialogueModal.ts`):** Mở bán 4 nguyên liệu rèn cơ bản (`Quặng Sắt Xám` `20G`, `Lõi Glitch` `22G`, `Mảnh Lăng Kính` `38G`, `Mảnh Thạch Anh` `40G`), bộ lọc mặc định `✓ Đúng hệ`, nâng cấp Balo (`40 → 80` ô), và **2 Chúc Phúc Chiến Đấu 5 Phút bằng Vàng**:
    - *Chúc Phúc Săn Báu (`120G`):* `+15% ATK`, `+10% SPD`, `+10% Crit`, **`+25% Vàng rơi`** & hồi 100% HP/Thể lực.
    - *Chúc Phúc Pháo Đài (`100G`):* `+25% DEF`, Khiên `12s` & hồi 100% HP/Thể lực.
  - **Mua Chìa Rương Gacha bằng Vàng (`[K]` — `GachaSystem.buyKeyWithGold`):** Nút `💰 MUA CHÌA` (`180G` Xuân · `320G` Đông · `520G` Hạ · `780G` Nhật Thực) với bảo hiểm Pity `10/25` & hiệu ứng *Lật Kèo Đổi Màu*.
  - **Bảng Công Dụng Của Vàng (`#hud-gold` → `#hud-gold-guide`):** Bấm trực tiếp vào số Vàng trên HUD để xem 5 cách tiêu Vàng kèm trạng thái Đủ/Thiếu theo thời gian thực.
- **Ma Trận Luyện Khí Kael (`+0 → +10`) & 25 Nhiệm Vụ:** `+1` dòng phụ, `+3` Tôi Luyện, **`+5` Khảm 8 Bột Sắc Tố** (ghi đè hoặc phối hợp phản ứng kép với `innateElement`), `+7` Hào Quang, `+10` Thức Tỉnh Lăng Kính, Hiến Tế 3 món + `150G` đổi đồ hiếm, Xúc Xắc Đổi Mệnh, cùng **25 Nhiệm Vụ** (`10` Chính tuyến + `12` Chuỗi phụ + `3` Bảng Truy Nã).

---

## 🎮 Điều Khiển (PC & Mobile Twin-Stick Touch)

| PC (`Bàn Phím & Chuột`) | Mobile / Tablet (`Twin-Stick Touch`) | Chức Năng |
| :--- | :--- | :--- |
| `W` `A` `S` `D` / Mũi tên | **Joystick Analog Trái** | Di chuyển mượt mọi hướng *(tự chạy nhanh không tốn thể lực)* |
| `Space` | Nút **`💨 LƯỚT`** | Dash lướt nhanh thuần hồi chiêu (`0.95s–1.30s`) & kích *Chroma Dodge* |
| `Chuột Trái (LMB)` / `Giữ LMB` | Chạm / Giữ-kéo **`⚔ ĐÁNH`** | Đánh thường 3 nhịp / Vận sức Tụ Lực (*Just-Charge* ở nhịp vàng) |
| `E` hoặc `Chuột Phải (RMB)` | Chạm **`✦ CHIÊU`** *(hoặc giữ-kéo 360°)* | **Kỹ năng Vũ khí `[E]`** định hướng/chọn vùng *(kéo góc trên-phải để hủy trên Mobile)* |
| `Q` | Nút **`🔥 TUYỆT`** | Kích hoạt **Tuyệt Kỹ Class `[Q]`** khi đạt `100% Overdrive` |
| `R` | Nút **`⟳ NẠP ĐẠN`** *(hiện khi cầm Nỏ)* | Nạp lại băng đạn Nỏ cho **Xạ Thủ Tinh Linh** *(Mobile thêm nút `🎯 TỰ NGẮM / NGẮM TAY`)* |
| `F` | Nút **`🖐 MỞ`** | Tương tác NPC, Đài Class, Trụ Sắc Màu, Bia Ký, Rương, Nhặt đồ/Quà Đội `🎁`, Cứu đồng đội, Chuyền Cờ, Shisa, Mời Giao Dịch |
| `1` `2` `3` `4` | Chạm thanh Hotbar / nút Thuốc | Dùng nhanh Thuốc Máu `[1]`, Tốc Hành hồi Lướt `[2]`, Cường Công `[3]`, Hộ Thuẫn & Dầu Phủ `[4]` |
| `C` | Chạm **Avatar HUD** / `HỒ SƠ [C]` | Mở **Studio Hồ Sơ, Danh Thiếp, Hiệu Ứng Tên/Vệt Chạy & 20 Ấn Ký Vinh Danh** |
| `Y` / `T` / `Z` | Khay **😊 Emote** / **📍 Ping** / **`🎙`** | Gửi **8 Biểu Cảm `[Y]`**, **6 Tín Hiệu Chiến Thuật `[T]`**, **WebRTC Voice Chat `[Z]`** |
| `P` | Nút **`COOP [P]`** | Mở phòng **Co-op Online 2–4 Người** & Hầm Ngục **Dungeon Quest** |
| `G` / `K` | Nút **`BANG [G]`** / **`GACHA [K]`** | Mở **Bang Hội & Kho Bang (`[G]`)** hoặc **Đài Rương Gacha Mùa (`[K]`)** |
| `L` / `O` / `N` | **`THƯ [L]`** / **`Đ.DANH [O]`** / **`S.KIỆN [N]`** | Mở **Hòm Thư (`[L]`)**, **Điểm Danh 7 Ngày `UTC+7` (`[O]`)** và **Sự Kiện & Gift Code (`[N]`)** |
| `I` hoặc `B` / `J` / `M` | Nút **`TÚI [I]`** / **`SỔ [J]`** / **`MAP [M]`** | Mở **Túi Đồ 4 Ô**, **Sổ Nhiệm Vụ & Biên Niên Sử**, **Bản Đồ 10 Vùng & Dịch Chuyển Nhanh** |
| `H` hoặc `F1` / `V` / `F3` / `-` `=` `0` | Nút **`HDẪN [H]`** / **`HUD [V]`** / **`📱`** | Cẩm Nang & 29 Phản Ứng / Thu gọn HUD / Telemetry `[F3]` / Chỉnh Camera Zoom / Bật tắt Touch |
| `ESC` / `F11` | Nút **`ESC`** · **`⛶`** | Menu Tạm Dừng (Âm lượng SFX/BGM, Cỡ chữ `Nhỏ/Vừa/Lớn`, Tầm nhìn) / Toàn màn hình |

---

## 📣 Kênh Quảng Bá & Truyền Thông (`marketing/`)

Toàn bộ tài liệu truyền thông & gói video đa nền tảng đều bám sát dữ liệu thực tế `PIXTEL v4.4.4` (**Zero AI Art/Video**):

| Tài Liệu / Media | Định Dạng / Nội Dung Chính | Đường Dẫn |
| :--- | :--- | :--- |
| **Chiến Lược GTM & Playbook** | Định vị chống AI-slop, 4 chân dung người chơi, 4 chiến dịch cộng đồng, lịch 14 ngày & tracking `?room=` + UTM | [`marketing/CAMPAIGN_PLAYBOOK.md`](marketing/CAMPAIGN_PLAYBOOK.md) |
| **Hồ Sơ Báo Chí Song Ngữ (EN + VI)** | Fact sheet `v4.4.4`, danh sách 5 Class, 6 cơ chế Co-op, Danh Thiếp `[C]`, Kinh tế Vàng & mục lục toàn bộ media | [`marketing/PRESS_KIT.md`](marketing/PRESS_KIT.md) |
| **Reddit & Hacker News (`EN`)** | Bài đăng chuẩn rule & tone cho `r/webgames`, `r/indiegaming`, `r/CoOpGaming`, `r/pixelart`, `r/PlayMyGame`, `r/gamedev` & `Show HN` | [`marketing/platforms/reddit-and-hn.md`](marketing/platforms/reddit-and-hn.md) |
| **TikTok / Reels / YT Shorts (`9:16`)** | Hook 0–2s, caption & hashtag cho 2 clip dọc + 3 kịch bản video trả lời comment | [`marketing/platforms/tiktok-reels-shorts.md`](marketing/platforms/tiktok-reels-shorts.md) |
| **Facebook / Zalo / Discord (`VI`)** | Bài cộng đồng Pixel/Indie VN, Discord announcement + Embed JSON (`og-banner.png`) & mẫu tin mời Zalo `?room=CODE` | [`marketing/platforms/facebook-zalo-discord-vn.md`](marketing/platforms/facebook-zalo-discord-vn.md) |
| **itch.io / YouTube / X / Product Hunt** | Mô tả `itch.io`/GameJolt, pitch CrazyGames/Poki, tiêu đề & chapter YouTube (`51.77s`), thread X 5 bài & Product Hunt | [`marketing/platforms/itch-youtube-x-producthunt.md`](marketing/platforms/itch-youtube-x-producthunt.md) |
| **Trailer & Vertical Shorts (`MP4`)** | Trailer `16:9` ([`pixtel-trailer-youtube-16x9.mp4`](marketing/videos/pixtel-trailer-youtube-16x9.mp4) — `51.77s`, `1280×720`, `11.24 MB`), Short Puzzles ([`pixtel-short-coop-puzzles-9x16.mp4`](marketing/videos/pixtel-short-coop-puzzles-9x16.mp4) — `13.93s`, `720×1280`, `1.29 MB`), Short Community ([`pixtel-short-community-vibe-9x16.mp4`](marketing/videos/pixtel-short-community-vibe-9x16.mp4) — `14.33s`, `720×1280`, `2.26 MB`) | [`marketing/videos/`](marketing/videos/) |
| **Key Art & OG Banner (`PNG`)** | OG Banner [`1200×630`](public/og-banner.png), YouTube Thumb [`1280×720`](marketing/assets/youtube-thumbnail-1280x720.png), itch.io Cover [`630×500`](marketing/assets/itch-cover-630x500.png), Social Collage [`1080×1080`](marketing/assets/social-square-1080x1080.png) | [`marketing/assets/`](marketing/assets/) |

---

## 💻 Chơi Online & Cài Đặt Local

### 1. Chơi Online & Tự Động Triển Khai
- **Chơi ngay trên Web:** **[https://pixtel.pages.dev/](https://pixtel.pages.dev/)** (Wiki: **[https://pixtel.pages.dev/wiki/](https://pixtel.pages.dev/wiki/)**).
- Pipeline GitHub Actions ([`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)) cùng cấu hình dự phòng [`.gitlab-ci.yml`](.gitlab-ci.yml) và [`.forgejo/workflows/ci.yml`](.forgejo/workflows/ci.yml) tự động chạy `export:map-drops`, `build:wiki`, `npm test`, `npm run build` và đồng bộ `./dist` lên Cloudflare Pages (`public/_worker.js`).
- Deploy thủ công từ local qua Wrangler: `npm run deploy` (hoặc `npm run deploy:preview` cho nhánh preview).

### 2. Chạy & Kiểm Thử Ở Máy Local
- Yêu cầu **Node.js v20+** (khuyến nghị `v22+`) và `npm`.

```bash
# 1. Clone repository từ GitHub
git clone https://github.com/TrungLegit/PixTel.git
cd PixTel

# 2. Cài đặt dependencies (Pixelify Sans, Be Vietnam Pro, PeerJS, ws, Vite, TypeScript...)
npm install

# 3. Tạo file cấu hình cục bộ (tùy chọn Supabase / Dedicated Server)
cp .env.example .env
# - Để trống VITE_SERVER_URL để chơi ngay Offline / Hybrid PeerJS + Cloud Relay
# - Hoặc chạy Dedicated REST + WebSocket Co-op Server tại http://127.0.0.1:8787

# 4. Chạy frontend Vite (http://127.0.0.1:5173/)
npm run dev

# 5. Chạy server REST + WebSocket ở terminal khác (tùy chọn)
npm run server
```

Các lệnh kiểm thử, xuất dữ liệu & đóng gói trong [`package.json`](package.json):

```bash
npm run export:map-drops   # Xuất 95 bảng rơi vật phẩm ra public/data/map-drops.{json,csv}
npm run build:wiki         # Sinh catalog 220 items, changelog & SEO cho /wiki/
npm run typecheck          # Kiểm tra TypeScript cả client & server
npm test                   # Chạy toàn bộ feature test suites tự động
npm run build              # Build production + PWA ra dist/
npm run build:server       # Bundle server ra dist-server/coopServer.mjs
npm run deploy:check       # Kiểm định artifact dist/ & check-secrets
```

Chi tiết hạ tầng Supabase, Cloudflare Pages, Render, backup và vận hành xem tại [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) và [docs/OPERATIONS.md](docs/OPERATIONS.md).

---

## 🏗️ Kiến Trúc & Cấu Trúc Dự Án

```text
PixTel/
├── .github/workflows/           # CI/CD deploy Pages, server, backup & keepalive
├── .gitlab-ci.yml               # Pipeline GitLab CI/CD (verify, preview, deploy)
├── .forgejo/workflows/ci.yml    # CI dự phòng Forgejo / Codeberg
├── index.html                   # Shell HTML, HUD Carved-Bronze, Co-op/Mobile layers & modals + OG metadata
├── admin.html                   # GameMaster Admin Dashboard tách bundle (admin-app)
├── wiki/index.html              # Bách Khoa Toàn Thư PIXTEL Wiki (/wiki/)
├── style.css                    # Theme Be Vietnam Pro + Pixelify Sans offline, font-scale & Mobile HUD
├── public/
│   ├── og-banner.png            # Social Open Graph banner 1200×630 (100% live gameplay capture)
│   ├── manifest.webmanifest     # Cấu hình PWA cài đặt fullscreen ngang trên Android / iOS
│   ├── sw.js                    # Service Worker cache tài nguyên PWA & /sfx/*
│   ├── _worker.js               # Cloudflare Pages edge routing (/admin, /wiki, GitHub sync)
│   ├── data/                    # map-drops.{json,csv}, wiki-catalog.json (220 items), wiki-changelog.json
│   └── licenses/                # Pixelify-Sans-OFL.txt
├── docs/
│   ├── media/                   # gameplay-demo.{mp4,gif}, 3 chapter GIFs & 14 screenshots v4.4.4
│   ├── DEPLOYMENT.md            # Hướng dẫn triển khai Supabase, Cloudflare Pages, Render & backup
│   └── ...                      # BALANCE.md, MAILBOX_AND_ADMIN.md, OPERATIONS.md, wiki-guides/...
├── marketing/
│   ├── CAMPAIGN_PLAYBOOK.md     # Chiến lược ra mắt, 4 stunt, lịch 14 ngày & ma trận tài sản
│   ├── PRESS_KIT.md             # Hồ sơ báo chí song ngữ EN + VI
│   ├── platforms/               # Copy chuẩn nền tảng: Reddit/HN, TikTok/Reels/Shorts, FB/Zalo/Discord, itch/YT/X/PH
│   ├── videos/                  # Trailer 16:9 HD & 2 Vertical Shorts 9:16
│   └── assets/                  # OG banner, YouTube thumbnail, itch.io cover, Social 1080×1080 collage
├── preview for devs/            # Nhật ký preview trực quan cho team (`2026-12-07` & lịch sử các wave)
├── server/                      # REST API, Dedicated WebSocket Co-op, Trade Escrow, Guilds, Mailbox, Events, Admin RBAC
├── supabase/                    # SQL migrations, RLS pgTAP tests & Edge Function pixtel-api
├── scripts/
│   ├── media/                   # Pipeline quay & ghép video/audio tự động (synth_pixtel_audio, record_promo_suite, compose_cards)
│   ├── production/              # Sinh icon Codixel 24×24 & atlas
│   └── ...                      # exportMapDrops.ts, buildWikiData.ts, build_rigged_enemies.ts, check-secrets.mjs
├── tests/                       # 138+ feature test suites (Combat, Elemental Arsenal, Loot/Gold, Co-op, Auth, Wiki, UI/Rig)
└── src/
    ├── main.ts                  # Khởi chạy font offline, Canvas, ?cinema=1 capture hook, Onboarding & Service Worker
    ├── game.ts                  # Vòng lặp 60FPS (480×270), Auto-Aim, Co-op Sync, Visuals & Input
    ├── audio/                   # bgmSequencer.ts & chiptuneSynth.ts (Web Audio 16-bit lai .ogg/.mp3)
    ├── data/                    # classes.ts (5 Class), elementalArsenal.ts, rangerItems.ts, items.ts (220), maps.ts (10), enemies.ts (27), elements.ts (9), achievements.ts (20)...
    ├── graphics/                # SkeletonRig 27 quái/boss, Paper-Doll, pixelfxHeroModels, profileCosmeticsRenderer (8 Nameplates + 9 Trails), Dual-Grid tileRenderer
    ├── net/                     # protocol.ts, coopClient.ts (PeerJS + Cloud Relay + WS), voiceChatManager.ts, gameGatewayClient.ts, account/trade/guild/liveops clients
    ├── systems/                 # combat.ts, attackSpeed.ts, coopActivities.ts (6 cơ chế + Shared Loot), dungeonRooms.ts, forgeSystem.ts, gachaSystem.ts, inventorySystem.ts, ItemEffectSystem.ts, saveSystem.ts
    ├── ui/                      # pixelUiKit, pixelCoreKit, Login/ClassSelect, HUD (+ Gold Guide), HeroProfileModal [C], InventoryModal [I], DialogueModal, ForgeModal, GachaModal, CoopModal, ChatPanel, Guild/Trade/Mailbox/Attendance/Events, MobileTouchUI
    ├── vfx/                     # pixelfx engine, fxAtlas & vfxManager
    ├── wiki/                    # Ứng dụng /wiki/ SPA tra cứu offline & live API
    └── admin/                   # Cổng quản trị GameMaster (/admin.html)
```

---

## 📜 Giấy Phép (License)

Dự án được phát hành theo giấy phép **MIT** — xem chi tiết tại [LICENSE](LICENSE). Bộ font **Be Vietnam Pro** & **Pixelify Sans Variable** được đóng gói nội bộ theo giấy phép **SIL Open Font License 1.1** ([OFL-1.1](public/licenses/Pixelify-Sans-OFL.txt) — chi tiết nguồn asset tại [docs/ASSET_SOURCES.md](docs/ASSET_SOURCES.md) & [docs/CREDITS.md](docs/CREDITS.md)).
