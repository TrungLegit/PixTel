# PIXTEL (`v4.7.2`)

> **Thế giới mở Ultra-HD 16-Bit Action RPG trên trình duyệt (PC · Mobile Twin-Stick PWA · Co-op Online 2–4 Người)** — Mở màn bằng **Intro Điện Ảnh 16-Bit 4 Beat 60 FPS** đối đầu **World Boss THE ERASER**, chinh phục **5 Hệ Phái** (nội tại riêng, kỹ năng định hướng/tái kích hoạt `[E]`/`[E2]`, hoạt ảnh 7 trạng thái Strafe & Kite và **5 Thanh Tài Nguyên độc lập** với đi bộ = `0` năng lượng & chạy Làng miễn phí), kích nổ **9 Nguyên Tố (`28+1` Phản Ứng)**, săn **Đại Kho `420` Vật Phẩm (`366` Trang Bị · `196` Vũ Khí)** qua **10 Bản Đồ · 13 NPC PA1 · 27 Quái & 8 Raid Boss 3 Phase**, rủ bạn bè qua **1 link `?room=CODE`** giải **6 Cơ Chế Co-op**, tùy biến **Danh Thiếp `[C]`** · **8 Bảng Tên động** · **9 Dải Lụa chạy** và **Cộng Hưởng Tổ Đội**.
>
> **Cam kết hình ảnh & âm thanh:** **100% Real In-Game Footage · Zero AI Art or AI Video** — toàn bộ ảnh chụp, GIF, trailer và video demo đều quay trực tiếp từ engine `480×270` Canvas 2D của **PIXTEL v4.7.2**, kết hợp nhạc nền giao hưởng 16-bit 6 lớp & SFX tổng hợp trực tiếp từ game.

### 🎮 **[CHƠI NGAY → `https://pixtel.pages.dev/`](https://pixtel.pages.dev/)** · 🎬 **[XEM VIDEO HD TRỰC TUYẾN → `/showcase.html`](https://trunglegit.github.io/PixTel/showcase.html)** · 📖 **[WIKI `/wiki/`](https://pixtel.pages.dev/wiki/)**

[![PIXTEL v4.7.2](https://img.shields.io/badge/PIXTEL-v4.7.2-ffe066?style=for-the-badge)](DEV_LOG.md)
[![5 Classes](https://img.shields.io/badge/5_Classes-Knight_%C2%B7_Mage_%C2%B7_Rogue_%C2%B7_Tinker_%C2%B7_Ranger-5ef2ff?style=for-the-badge)](#5-lớp-nhân-vật--hệ-thống-5-thanh-tài-nguyên-v472)
[![420 Items](https://img.shields.io/badge/420_Items-366_Gear_%C2%B7_196_Weapons_%C2%B7_19_Sets-c084fc?style=for-the-badge)](#4-ô-trang-bị-đại-kho-420-vật-phẩm--kinh-tế-vàng)
[![10 Maps · 8 Raid Bosses](https://img.shields.io/badge/10_Maps_%C2%B7_8_Bosses-13_NPC_PA1_%C2%B7_27_Rigged_Mobs-ff7868?style=for-the-badge)](#10-bản-đồ-13-npc-pa1-27-quái--8-raid-boss-3-phase)
[![Co-op 2-4P](https://img.shields.io/badge/Co--op_2--4P-WebRTC_%2B_Cloud_Relay_%2B_6_Puzzles-44ee88?style=for-the-badge)](#3-trụ-cột-gameplay-co-op-đánh-quái--6-cơ-chế-giải-đố--cộng-đồng-sống-động)
[![152/152 Suites PASS](https://img.shields.io/badge/Tests-152%2F152_Suites_PASS-44ee88?style=for-the-badge)](#2-chạy--kiểm-thử-ở-máy-local)
[![Play Online](https://img.shields.io/badge/Play_Online-https%3A%2F%2Fpixtel.pages.dev%2F-44ee88?style=for-the-badge&logo=cloudflarepages&logoColor=white)](https://pixtel.pages.dev/)
[![Watch Live HD](https://img.shields.io/badge/Watch_HD_Online-Showcase_Player-ff66d8?style=for-the-badge)](https://trunglegit.github.io/PixTel/showcase.html)

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.x-646cff?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Canvas 2D](https://img.shields.io/badge/Canvas_2D-480%C3%97270_Ultra--HD_16--Bit_%2B_pixelfx_%2B_codixel-ff66d8?style=flat-square)](#kiến-trúc--cấu-trúc-dự-án)
[![Font](https://img.shields.io/badge/Font-Pixelify_Sans_%2B_Be_Vietnam_Pro_Offline-ffe066?style=flat-square)](public/licenses/Pixelify-Sans-OFL.txt)
[![License: MIT](https://img.shields.io/badge/License-MIT-7ef2ff?style=flat-square)](LICENSE)

---

## 🎬 Trình Chiếu Gameplay Trực Tiếp (`PIXTEL v4.7.2`)

> Toàn bộ cảnh gameplay bên dưới **tự phát trực tiếp ngay trong trang** (cả trên PC & ứng dụng GitHub Mobile). **Chạm vào bất kỳ khung hình nào** để xem ngay bản **HD `720p` kèm nhạc giao hưởng 16-bit & SFX trực tuyến trên trình duyệt** — không cần tải file!

### 1. 🎬 Gameplay Demo Toàn Cảnh `v4.7.2` *(Intro 60 FPS → Sóng Màu → 4P Raid Boss → 6 Giải Đố → Thị Trấn → Mobile)*
[![Xem trực tiếp Gameplay Demo Toàn Cảnh PIXTEL v4.7.2 có âm thanh](docs/media/gameplay-demo.gif)](https://trunglegit.github.io/PixTel/showcase.html?v=gameplay)

**[▶ Xem bản HD `720p` có âm thanh trực tuyến (`0:58`)](https://trunglegit.github.io/PixTel/showcase.html?v=gameplay)** · **[📺 Xem bản Trailer có nhãn Hồi 0–V](https://trunglegit.github.io/PixTel/showcase.html?v=trailer)** · **[🎮 Vào game chơi ngay](https://pixtel.pages.dev/)**

### 2. ⚡ Intro Điện Ảnh 16-Bit 4 Beat 60 FPS (`v4.7.1` · Boss `THE ERASER` đối chưởng 9 Sắc)
[![Xem trực tiếp Intro Điện Ảnh 4 Beat 60 FPS đối đầu THE ERASER](docs/media/intro-cinematic.gif)](https://trunglegit.github.io/PixTel/showcase.html?v=intro)

**[▶ Xem bản HD `720p` kèm nhạc giao hưởng 64 bước (`0:08`)](https://trunglegit.github.io/PixTel/showcase.html?v=intro)**

### 3. ⚔️ Thực Chiến Co-op 4 Người & Săn Raid Boss 3 Phase (`Blight Prism`)
[![Xem trực tiếp Co-op 4 Người Săn Raid Boss 3 Phase](docs/media/coop-combat-boss.gif)](https://trunglegit.github.io/PixTel/showcase.html?v=gameplay&t=11)

*Telegraph 3 màu · **Cộng Hưởng Tổ Đội** (`+8%` burst & `+5%` Nộ `[Q]`) · Xóa Vùng Tẩy Trắng · Cứu đồng đội `[F]` `25s` · Rơi Cổ Vật* — **[▶ Xem trực tiếp Hồi II có âm thanh](https://trunglegit.github.io/PixTel/showcase.html?v=gameplay&t=11)**

### 4. 🧩 6 Cơ Chế Giải Đố Tổ Đội Co-op (`1–4 Người`)
[![Xem trực tiếp 6 cơ chế giải đố tổ đội Co-op](docs/media/coop-puzzles.gif)](https://trunglegit.github.io/PixTel/showcase.html?v=puzzles)

*`Ô Nguyên Tố` · `Mạch XOR` · `Ma Trận 3×3` · `Vượt Tia Laser Obby` · `Giữ Căn Cứ` · `Cướp & Chuyền Cờ`* — **[▶ Xem trực tiếp clip dọc 9:16 có âm thanh (`0:14`)](https://trunglegit.github.io/PixTel/showcase.html?v=puzzles)**

### 5. 🌈 Quảng Trường 13 NPC PA1, Bang Hội `[PRISM]` & Chạy Làng Miễn Phí
[![Xem trực tiếp Thị Trấn Khởi Nguyên 13 NPC PA1 và cộng đồng PIXTEL](docs/media/community-hub.gif)](https://trunglegit.github.io/PixTel/showcase.html?v=community)

*Chạy Làng `0` năng lượng · 8 Bảng Tên động · 9 Vệt Chạy · Chat/Voice `[Z]` · Giao dịch Escrow & Bang `[G]`* — **[▶ Xem trực tiếp clip dọc 9:16 có âm thanh (`0:15`)](https://trunglegit.github.io/PixTel/showcase.html?v=community)**

### 6. 📱 Mobile Twin-Stick PWA (`v4.7.2` · Đi Bộ = `0` Năng Lượng & Nút `CHẠY` Riêng)
[![Xem trực tiếp Mobile Twin-Stick PWA v4.7.2 đi bộ 0 năng lượng](docs/media/mobile-gameplay.gif)](https://trunglegit.github.io/PixTel/showcase.html?v=gameplay&t=49)

*Joystick đi bộ không tốn năng lượng · Nút bật/tắt `CHẠY` & `AUTO` tách biệt · Kéo ngắm `[E]` trực quan (`0px²` đè)* — **[▶ Xem trực tiếp Hồi V Mobile có âm thanh](https://trunglegit.github.io/PixTel/showcase.html?v=gameplay&t=49)**

---

## ✨ Có Gì Mới Từ `v4.5.0` → `PIXTEL v4.7.2`?

| Phiên Bản | Nâng Cấp Trọng Tâm |
| :--- | :--- |
| **`v4.7.2`** | **Tái Cân Bằng Đường Cong Năng Lượng 5 Class & Đi Bộ = `0` Năng Lượng:** Gỡ bỏ tự động chạy ẩn trên joystick Mobile và khôi phục nút bật/tắt **`CHẠY`** riêng; **Làng An Toàn chạy miễn phí (`0/s` + hồi `2.0×`)**; thám hiểm giảm **50% tiêu hao chạy** (`60–73s` liên tục, hồi `1.5×`, trễ nhả `<= 0.25s`); tăng dung lượng & tăng trưởng theo cấp (`+2..+4/cấp`), giảm chi phí Dash/Charge/`[E]` và tăng hoàn trả nội tại cho cả 5 Class; vá triệt để quầng đen trên canvas xem trước `[E]`/`[Q]` màn Tạo Nhân Vật. |
| **`v4.7.1`** | **Zero-Stall 60 FPS Cinematic Intro Overhaul:** Triệt tiêu hoàn toàn treo cứng ở Beat 2 & khựng đầu game (`0` longtask suốt `7.4s`, `p95 = 16.7ms`), đại tu nghệ thuật pixel 16-bit cả 4 Beat với Dải Ngân Hà Bayer 1px, núi nắng nướng sẵn, **Boss `THE ERASER` Ultra-HD gốc** đối chưởng Tia Lăng Kính 9 Sắc và chuyển cảnh mượt thẳng vào `login_bg.png`. |
| **`v4.7.0`** | **Đại Tu Đồ Họa Ultra-HD Pixel, 196 Vũ Khí, 13/13 NPC PA1, 27 Quái/Boss & Chống Crash VRAM:** Rim-light 3D, viền chọn lọc `selout`, 7 phom giáp rõ nét, 158 vũ khí mang `innateElement` + 5 vũ khí `cursed`, **13/13 NPC PA1** 4 khung hình có chớp mắt & chân dung sống, khí quyển 10 bản đồ `WorldAtmosphereSystem`, 36-slot Ground Impact Decals, tối ưu `pixelfx` (`83/83` `0` warning) và **Bộ Điều Tốc Chất Lượng 3 Tầng** tự giải phóng VRAM chống crash. |
| **`v4.6.0 – v4.6.3`** | **Đại Kho `420` Vật Phẩm (`366` Trang Bị · `10` Bộ Set mới · `50` Bản Vẽ Rèn)**, **Non-Circular PixelFX VFX** (`0` vòng tròn lặp), Co-op **`25s` Rejoin Grace (`rejoinToken`)** + **Phòng Công Khai `[P]`** + **Cộng Hưởng Tổ Đội (`+8%` burst & `+5%` Nộ `[Q]`)**, cứng hóa bảo mật `?api=`/`?ws=`, an toàn túi đầy Gacha/Đài Class và **Responsive 17 Viewport (`0px²` chồng lấn)**. |
| **`v4.5.0 – v4.5.4`** | **MMORPG Power Budget + `statGrowth` + Đại Tu 5 Nội Tại & 20 Chiêu Thức (Recast `[E2]`)**, **4 Vai Trò Mob AI + 3 Elite Affixes + Raid Boss 3 Phase / Telegraph 3 Màu / Stagger Check**, **Hoạt Ảnh 7 Trạng Thái + Strafe & Kite + Hitstop 60FPS**, **5 Thanh Tài Nguyên & Tích Nộ `[Q]` Riêng Từng Class**, và **Tối Ưu Hiệu Năng Swarm Wave 2** (`main` giảm `-91.8%`, `0` circular chunk, `0` `Math.hypot` trong hotloop). |

---

## 🔥 3 Trụ Cột Gameplay Co-op: Đánh Quái · 6 Cơ Chế Giải Đố · Cộng Đồng Sống Động

### 1. ⚔️ Co-op 2–4P Raid Boss & Cộng Hưởng Tổ Đội (`[P]` / `?room=CODE`)
- **Mạng Lai Xuyên 4G / CG-NAT + Giữ Ghế `25s` (`src/net/coopClient.ts`, `server/coopServer.ts`):** Kết hợp **PeerJS WebRTC P2P**, **Supabase Realtime Cloud Relay** và **Dedicated WebSocket Server (`npm run server`)** với **`rejoinToken` giữ ghế `25s`** chống rớt phòng khi chập chờn mạng, cùng **Phòng Công Khai `[P]`** vào nhanh 1 chạm.
- **Cộng Hưởng Tổ Đội (`✦ CỘNG HƯỞNG TỔ ĐỘI`) & Hồi Sinh `[F]`:** Đồng đội phối hợp đánh bồi trong `2.5s` hoặc kích phản ứng chéo kích nổ **`+8%` sát thương nguyên tố burst & `+5%` Nộ `[Q]`** (ICD `4s`). Đồng đội gục (`🆘`, `20s`) được cứu dậy bằng `[F]` (`35%` HP, hồi chiêu người cứu `25s`).
- **Clean Loot Curation & Hầm Ngục `Khô Gà Shisa`:** Chiến lợi phẩm rơi riêng (**Instanced Loot**) đã lọc sạch (`<= 2` món/quái thường, `3`/Mini-Boss, `5`/Boss, tự khớp Class hoặc đổi Vàng); 5 độ khó Hầm Ngục (*Easy → Nightmare*, Hardcore 1 mạng `+35%` EXP & Drop, `+3%` EXP/bạn bè) và linh thú **`Khô Gà Shisa`** (`+45% EXP`, `+75% Vàng`, `+2` lượt rơi đồ).

### 2. 🧩 6 Cơ Chế Giải Đố & Hoạt Động Tổ Đội Tự Co Giãn (`1–4P`)
Hệ thống **`CoopActivitySystem` (`src/systems/coopActivities.ts`)** chạy Host-authoritative, tự co giãn độ khó theo quân số `N = 1..4`:

| Cơ Chế | Mã Hệ Thống | Cách Phối Hợp Tổ Đội |
| :--- | :--- | :--- |
| **🔮 Ô Nguyên Tố Mở Phong Ấn** | `elemental_pads` | Cả đội (`2–4` người) đứng đồng thời lên các **Ô Nguyên Tố** để kéo tia năng lượng tụ tâm phá phong ấn vàng & mở rương báu. |
| **⚡ Giải Đố Mạch Cổ Ngữ XOR** | `logic_circuit` | Tương tác `[F]` tại `3–6` Trụ Cổ Ngữ liên kết kiểu **XOR / Lights-Out** để thắp sáng toàn bộ dây mạch vàng. |
| **🧩 Xếp Hình Ma Trận `3×3`** | `pattern_puzzle` | Phối hợp `[F]` bật/tắt lưới `3×3` sao cho các ô tinh thể phát sáng khớp 100% với khung viền vàng mục tiêu. |
| **🏃 Vượt Chướng Ngại Vật Laser Obby** | `obby_gauntlet` | Một phần đội đứng giữ **Đệm Ngắt Gió** để chuyển tia laser pha đỏ thành **vạch xanh an toàn** cho đồng đội chạy tới **Cột Đích Lăng Kính**. |
| **🏰 Giữ Căn Cứ Lăng Kính** | `hold_base` | Tập trung trong vòng bảo hộ quanh **Lõi Lăng Kính**, thủ vững trước **3 đợt quái công thành** tăng dần theo quân số. |
| **🚩 Cướp & Chuyền Cờ Tinh Thể** | `capture_flag` | Đoạt **Cờ Sắc Quang**, bấm **`[F]` chuyền cờ** cho đồng đội trong phạm vi `110px` và hộ tống về Bệ Căn Cứ. |

### 3. 🌈 Cộng Đồng Sống Động, Danh Thiếp `[C]`, Voice `[Z]`, Escrow & Bang Hội `[G]`
- **Thị Trấn Khởi Nguyên & Gateway Cloud:** 5 shard Aethel (`<= 50` người/shard, instance `<= 20` người/map), **13/13 NPC PA1** 4 khung hình có nhịp thở & chân dung sống, chống đăng nhập trùng bằng `X-Session-Lease`.
- **Studio Hồ Sơ & Danh Thiếp 4 Tab (`[C]` — `src/ui/HeroProfileModal.ts`):** **16 Avatar Pixel**, `#Tagname`, `About Me`, **6 Phông nền**, sân khấu 60FPS xem trước **8 Bảng Tên động**, **9 Dải Lụa/Vệt Chạy thế giới thật**, **4 Ấn Nổ Vinh Danh** và **20 Ấn Ký Sáng Tạo & Bí Mật** (ghim tối đa 3 huy hiệu `📌`).
- **Giao Tiếp & Kinh Tế Cộng Đồng:** Chat đa kênh (`Tổng / Thế Giới / Khu Vực / Tổ Đội / Bang Hội / Thì Thầm`), **8 Emotes `[Y]`**, **6 Tactical Pings `[T]`**, **WebRTC Voice Chat `[Z]`** (PTT + VAD), **Thả Quà Đội `🎁`** chống dupe 100%, **Giao Dịch Escrow 2 Chiều (`/trade` / `[F]`)**, **Bang Hội `[G]`** (4 vai trò, Kho Bang, Nhiệm Vụ Tuần `UTC+7`, BXH) và **LiveOps** (`[L]` Hòm Thư · `[O]` Điểm Danh 7 Ngày `UTC+7` · `[N]` Sự Kiện & Gift Code).

---

## 📸 Bộ Ảnh Chụp Thực Tế (`PIXTEL v4.7.2` — 100% Live Chromium Capture)

### Intro 60 FPS, Mở Đầu & Tạo Nhân Vật
| Intro Beat 3: THE ERASER Clash (`v4.7.1`) | Màn Hình Login (Carved-Bronze 16-bit) | Tạo Nhân Vật Ultra-HD & `[Q]` Preview | Chọn 5 Class (`SKILL [Q] PREVIEW`) |
| :---: | :---: | :---: | :---: |
| ![Intro Beat 3 THE ERASER đối chưởng 9 sắc](docs/media/intro-boss-clash.png) | ![Màn hình Login PIXTEL v4.7.2](docs/media/login-screen.png) | ![Màn hình Tạo Nhân Vật 5 Class Ultra-HD](docs/media/character-create.png) | ![Màn hình Chọn 5 Class PIXTEL v4.7.2](docs/media/class-select.png) |
| **Boss `THE ERASER` Ultra-HD đối chưởng Tia Lăng Kính 9 Sắc** | **Chuyển cảnh mượt từ Cột Cầu Vồng sang Login & Phòng Co-op** | **Xem trước Tuyệt Kỹ `[Q]` trong suốt không quầng đen & chỉ số chuẩn** | **Đầy đủ 5 Class, tăng trưởng `+perLevel/cấp` & Nộ `[Q]` riêng** |

### Thế Giới Ultra-HD, Raid Boss 3 Phase, Giải Đố & Quảng Trường 13 NPC PA1
| Sóng Khôi Phục Màu & Tài Nguyên `v4.7.2` | Raid Boss 4P & Cộng Hưởng Tổ Đội | Giải Đố Co-op (`Ô Nguyên Tố 4P`) | Quảng Trường 13 NPC PA1 & Quà Đội |
| :---: | :---: | :---: | :---: |
| ![Chiến đấu và Sóng Khôi Phục Màu v4.7.2](docs/media/combat-color-wave.png) | ![Co-op 4 Người Săn Boss Blight Prism](docs/media/coop-boss-raid.png) | ![Cơ chế giải đố Ô Nguyên Tố 4P](docs/media/coop-puzzles.png) | ![Thị Trấn Khởi Nguyên 13 NPC PA1 & Chat](docs/media/community-town.png) |
| **Sóng màu 16-bit, khí quyển hạt & thanh `TL · 165/165` tăng theo cấp** | **`CỘNG HƯỞNG TỔ ĐỘI`, xóa Vùng Tẩy Trắng, cứu `🆘` & rơi Cổ Vật** | **Header `🔮 Ô NGUYÊN TỐ`, tia dẫn sáng & 4 đồng đội phối hợp** | **Chạy Làng miễn phí (`TL 165/165`), NPC PA1, Emotes & Chat `[PRISM]`** |

### Studio Danh Thiếp, Đại Kho 4 Ô, Lò Rèn Pixel, Bản Đồ 10 Vùng & Mobile Twin-Stick
| Studio Danh Thiếp & 20 Ấn Ký `[C]` | Túi Đồ 4 Ô & Paper-Doll Ultra-HD `[I]` | Ma Trận Luyện Khí Pixel (`+0 → +10`) | Bản Đồ 10 Vùng `[M]` |
| :---: | :---: | :---: | :---: |
| ![Studio Hồ Sơ và Danh Thiếp Co-op](docs/media/calling-card-studio.png) | ![Túi Đồ 4 Ô Trang Bị Ultra-HD](docs/media/inventory.png) | ![Ma Trận Luyện Khí và Khảm 8 Sắc Tố](docs/media/prism-forge.png) | ![Bản Đồ Thế Giới 10 Khu Vực](docs/media/world-map.png) |
| **16 Avatar, `#Tagname`, 8 Bảng Tên, 9 Vệt Chạy & 20 Ấn Ký** | **Đủ 4 ô `Vũ Khí / Mũ / Giáp / Nhẫn`, Paper-Doll `1.2×` & Set `(4/4)`** | **Hoạt ảnh Đe Cường Hóa, Pity `+20%/+25%`, `+5` Khảm 8 Sắc Tố** | **10 bản đồ, 8 Cổng Niêm Phong, theo dõi % khôi phục màu & Fast Travel** |

| Modal Tài Khoản (Cloud / Guest) | Sổ Nhiệm Vụ & Biên Niên Sử `[J]` | Mobile Twin-Stick PWA (`844×390`, nút `CHẠY` riêng) |
| :---: | :---: | :---: |
| ![Modal Đăng Ký & Cloud Aethel-1](docs/media/auth-modal.png) | ![Sổ Nhiệm Vụ và Biên Niên Sử Aethel-16](docs/media/quest-journal.png) | ![Giao Diện Mobile Twin-Stick v4.7.2](docs/media/mobile-twin-stick.png) |
| **Email + Username + mật khẩu an toàn & nâng cấp Khách → Cloud** | **10 Chính Tuyến, 12 Phụ Tuyến, 3 Truy Nã, 8 Bia Ký & 6 Phim Cốt Truyện** | **Đi bộ = `0` năng lượng, nút `CHẠY` & `AUTO` tách biệt, kéo ngắm `[E]` `0px²` đè** |

---

## ⚔️ 5 Lớp Nhân Vật & Hệ Thống 5 Thanh Tài Nguyên (`v4.7.2`)

Mỗi Class sở hữu **Nội tại riêng**, **chuỗi chiêu MOBA × MMORPG (gồm tái kích hoạt `[E2]`)**, **hoạt ảnh 7 trạng thái Strafe & Kite**, **nguồn tích Nộ `[Q]` đặc thù** và **Thanh Tài Nguyên riêng** đã tái cân bằng mượt mà ở `v4.7.2`:
- **Đi bộ bình thường = `0` năng lượng** trên cả PC và Mobile (không bao giờ gây đi chậm kiệt sức).
- **Làng An Toàn:** Chạy nhanh **MIỄN PHÍ (`0/s`)** và vẫn hồi **`2.0×`** ngay cả lúc chạy.
- **Thám hiểm ngoài giao tranh:** Chạy nhanh chỉ tốn **`50%` `sprintPerSec`** (`60–73s` chạy liên tục), hồi **`1.5×`**, trễ nhả chạy `<= 0.25s`.

| Class | Tài Nguyên & Tăng/Cấp | Hồi/s (Chiến / Thám / Làng) | Chạy/s · Dash · Tụ · `[E]`/`[E2]` | Nội Tại & Hoàn Trả | Chiêu `[E]` & Tuyệt Kỹ `[Q]` |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **PRISM KNIGHT**<br>*Vệ Binh Lăng Kính* | **Thể Lực (`TL`)**<br>`120` (`+3/cấp`) | `24` / `36` / `48` | `4.0` · `14` · `16` · `14`/`8` | **Phản Chiếu Lăng Kính:** 5 Quang Năng hoàn **`+18 TL`**, nổ `[Prism]` phá 20% Giáp Trắng & tạo khiên tổ đội `8%` MaxHP | **`[E]` Xung Kích Khiên + Tường Khiên → `[E2]` Tia Prism**<br>**`[Q]` Pháo Đài Cầu Vồng** (`+35%` DEF tổ đội, khiêu khích Boss) |
| **CHROMA MAGE**<br>*Pháp Sư Sắc Độ* | **Ma Lực (`ML`)**<br>`150` (`+4/cấp`) | `22` / `33` / `44` | `4.5` · `15` · `18` · `22` | **Cộng Hưởng Sắc Độ:** Nổ phản ứng 2 hệ hoàn **`+16 ML`**, `+8%` Nộ `[Q]`, `-0.5s` hồi `[E]` & `+10%` SPD | **`[E]` Tinh Trận Trọng Lực** (gom + trói vùng)<br>**`[Q]` Nhật Thực Thất Sắc** (5 đợt thiên thạch + vùng `+15%` DMG) |
| **BIT ROGUE**<br>*Sát Thủ Điểm Ảnh* | **Nội Năng (`NN`)**<br>`110` (`+2/cấp`) | `34` / `51` / `68` | `3.0` · `10` · `14` · `18`/`0` | **Đột Kích Điểm Ảnh:** Đánh lưng/sau Dash `+30%` Crit DMG & tích 3 Dấu Ấn; N3 kích nổ hoàn **`+18 NN`** (`+10% Q` ở 3 ấn) | **`[E]` Ảnh Kích Đột Nhập → `[E2]` Biến Về Bóng (`0 NN`)**<br>**`[Q]` Vũ Điệu Phân Thân** (2 Phân Thân đồng bộ 6s) |
| **PIXEL TINKER**<br>*Kỹ Sư Mạch Sáng* | **Điện Năng (`ĐN`)**<br>`130` (`+3/cấp`) | `22` (`30.8` trụ) / `33` / `44` | `4.0` · `14` · `18` · `24` | **Mạch Quá Tải:** Duy trì 2 Pháo Tháp; bắn trúng trụ hồi 15% HP & `+35%` tốc bắn; đứng gần trụ **`+40%` tốc hồi ĐN** | **`[E]` Pháo Xung Kích EMP + Phản Lực Lùi**<br>**`[Q]` Giao Thức Siêu Mạch** (Drone hồi máu đội + Siêu Pháo 3 tia) |
| **CHROMA RANGER**<br>*Xạ Thủ Tinh Linh* | **Tập Trung (`TT`)**<br>`120` (`+3/cấp`) | `26` / `39` / `52` | `3.5` · `12` · `16` · `16` | **Điểm Yếu Sắc Độ:** 3 đòn liên tiếp nổ `%` MaxHP `[Wind]`, hoàn **`+15 TT`**, `+8%` Nộ `[Q]` & `+15%` ASPD ×3 tầng | **`[E]` Lộn Gió Bắn Xuyên** (reset đòn + Song Tiễn)<br>**`[Q]` Săn Mồi Sắc Độ** (`+30%` ASPD, `+20%` SPD/Xuyên Giáp, tên phụ) |

- **8 Phân Nhánh Cung & Nỏ cho Chroma Ranger (`src/data/rangerPresets.ts`):** `Shortbow`, `Recurve Bow`, `Longbow`, `Elemental Bow` và 4 dòng Nỏ nạp đạn `[R]` (`Light`, `Repeating`, `Heavy`, `Precision Crossbow`), bắn Điểm Yếu Boss xoay vòng.

---

## 🗺️ 10 Bản Đồ, 13 NPC PA1, 27 Quái & 8 Raid Boss 3 Phase

Toàn bộ thế giới mở `Aethel-16` trong **`MAP_CATALOG` (`src/data/maps.ts`)** gồm **10 Bản Đồ**, **8 Cổng Niêm Phong leo thang**, **13/13 NPC PA1** 4 khung hình có chân dung động, **19 loài quái chia 4 vai trò AI (`Bruiser / Flanker / Artillery / Support`) + 3 Elite Affixes**, và **8 Raid Boss 3 Phase (`100% → 65% → 30% HP`)** với **Telegraph 3 màu** (Đỏ chặn/né · Tím xuyên khiên · Vàng `Stagger Check` phá giáp choáng `3.5s` `+35% DMG`) & Vùng Tẩy Trắng xóa sạch bằng Tuyệt Kỹ `[Q]`:

| Bản Đồ (`MapId`) | Tên Khu Vực | Cấp Độ / Độ Khó | NPC PA1 Chuyên Trách | Quái Vật & Thủ Lĩnh (`Boss`) |
| :--- | :--- | :---: | :--- | :--- |
| **`town`** | **Thị Trấn Khởi Nguyên** *(+ Ngoại Vi Rừng)* | `SAFE` (`Chạy miễn phí`) | `Elian`, `Kael`, `Mira` & `Thủ Vệ Veyra` | Đài Chuyển Chức 5 Hệ, Rương Cá Nhân, Đài Gacha, Bảng Thông Báo, 2 Bia Ký & Ngoại Vi Lv 1 |
| **`meadow`** | **Đồng Cỏ Xám** | `LV 1–5` (`Khởi Đầu`) | `Trinh Sát Rừng Rowan` | `Slime Rêu`, `Bọ Diệp Lục`, `Xạ Thủ Gai`, `Bướm Gió Bào Tử`, Mini-Boss `Golem Rễ` · **Boss: `XING WARDEN`** |
| **`beach`** | **Bãi Biển San Hô** *(Expansion)* | `LV 3–6` (`Khởi Đầu`) | `Ngư Dân San Hô Corin` | `Bọ Diệp Lục`, `Bướm Gió Bào Tử`, `Lăng Kính Trôi` · **Boss: `BEACH WARDEN`** |
| **`quartz`** | **Rừng Thạch Anh** | `LV 5–10` (`Thử Thách`) | `Học Giả Pha Lê Lyra` | `Lăng Kính Trôi`, `Dơi Pha Lê`, `Cua Thạch Anh`, `Nhện Tụ Điện`, Mini-Boss `Kỵ Sĩ Thạch Anh` · **Boss: `BLIGHT PRISM`** |
| **`marsh`** | **Đầm Lầy Mù Sương** *(Expansion)* | `LV 6–9` (`Thử Thách`) | `Dược Sư Đầm Sương Vesper` | `Lăng Kính Trôi`, `Dơi Pha Lê`, `Cua Thạch Anh` · **Boss: `MARSH BLIGHT`** |
| **`amber`** | **Hầm Mỏ Hổ Phách** | `LV 10–15` (`Nguy Hiểm`) | `Thợ Đúc Hổ Phách Durgan` *(Rèn +1..+7)* | `Thằn Lằn Dung Nham`, `Hỏa Hồn Nhựa Cây`, `Lư Hỏa Hổ Phách`, Mini-Boss `Chiến Binh Hổ Phách` · **Boss: `GILDED NULL`** |
| **`volcano`** | **Núi Lửa Tro Đỏ** *(Expansion)* | `LV 12–14` (`Tận Diệt`) | `Lửa Sư Tro Đỏ Ignis` | `Thằn Lằn Dung Nham`, `Hỏa Hồn Nhựa Cây`, `Chiến Binh Hổ Phách` · **Boss: `VOLCANO NULL`** |
| **`ice_cave`** | **Hang Băng Lam** *(Expansion)* | `LV 15–18` (`Ác Liệt`) | `Băng Tế Tư Glacia` | `Khối Lỗi Cổ Đại`, `Bóng Nhiễu`, `Hiệp Sĩ Vô Sắc`, `Kẻ Gác Cổng Hư Vô` · **Boss: `FROST NULL`** |
| **`ruins`** | **Phế Tích Vô Sắc** | `LV 15–20` (`Tối Thượng`) | `Hiệp Sĩ Tàn Tích Kaelen` *(Tái Triệu Hồi Boss)* | `Khối Lỗi Cổ Đại`, `Bóng Nhiễu`, `Hiệp Sĩ Vô Sắc`, `Phán Quan Thời Không` · **World Boss: `THE ERASER`** (3 Phase) |
| **`dungeon_sanctum`** | **Bí Cảnh Đền Thờ Vô Sắc** | `LV 10–18` (`5 Phòng · Tầng I/II/III`) | `Quan Giám Khảo Orin` | Kiểm định `Lv >= 10, ATK+MAG >= 75, DEF >= 35, MaxHP >= 480`; 5 phòng thử thách + **`Gilded Null`** & **`Khô Gà Shisa`** |

- **29 Phản Ứng 9 Nguyên Tố (`src/data/elements.ts`):** `Hỏa`, `Băng`, `Mộc`, `Lôi`, `Gió`, `Chấn Động`, `Hư Không`, `Sắc Độ`, `Lăng Kính` — **28 phản ứng theo cặp** (`0.85s` ICD) + **Khúc Xạ Cầu Vồng (`Prism`)** không xóa Ấn gốc và bắn thêm 3 tia truy kích.

---

## 🎒 4 Ô Trang Bị, Đại Kho `420` Vật Phẩm & Kinh Tế Vàng

- **4 Ô Trang Bị Ultra-HD (`Vũ Khí`, `Mũ`, `Giáp`, `Nhẫn`):** Lưới túi `[I]` `7–9` cột gọn (`40 → 80` ô, tối đa lưu `96` món an toàn khi đổi Class/Gacha), Paper-Doll `rigScale=1.2` không cắt đỉnh, 5 bộ lọc tiếng Việt, huy hiệu `▲` so sánh nhanh và `🎁 THẢ CHO ĐỘI`.
- **Đại Kho `420` Vật Phẩm (`366` Trang Bị · `196` Vũ Khí · `19` Bộ Set — `src/data/grandArmory.ts`, `elementalArsenal.ts`):**
  - **200 Trang Bị Grand Armory (`v4.6.0`):** `100` vũ khí khóa Class (`20`/class, phủ đủ 8 nhánh Cung/Nỏ), `35` Mũ, `35` Giáp, `30` Phụ kiện phủ **Lv.1 → Lv.28**, **6 phẩm chất** (gồm `8` món `cursed` phát hào quang Hư Không), **10 Bộ Set 3 món mới**, **50 bản vẽ Lò Rèn mới** (tổng **`135` bản vẽ**) và **29 nội tại chiến đấu sống** (`ItemEffectSystem.ts`).
  - **26 Món Elemental Arsenal (`Lv.4–24`):** Nguyên tố gốc `innateElement` ngay từ `+0` (`158` vũ khí toàn kho có nguyên tố bẩm sinh) cùng Exotic, Cổ Vật Ẩn và đồ Mùa Gacha.
- **Kinh Tế Vàng (`G`) & Lò Rèn Kael (`+0 → +10`):** Thương Nhân Mira bán nguyên liệu rèn + **2 Chúc Phúc 5 phút** (*Săn Báu +25% Vàng* `120G`, *Pháo Đài* `100G`), mua **Chìa Gacha bằng Vàng** (`180G–780G`, bảo vệ trước khi trừ chìa nếu túi đầy), bảng **Công Dụng Của Vàng** ngay trên HUD, Lò Rèn có hoạt ảnh đe pixel + Pity `+20%/+25%` + `+5` Khảm 8 Sắc Tố + `+10` Thức Tỉnh Lăng Kính.

---

## 🎮 Điều Khiển (PC & Mobile Twin-Stick Touch PWA)

| PC (`Bàn Phím & Chuột`) | Mobile / Tablet (`Twin-Stick Touch`) | Chức Năng |
| :--- | :--- | :--- |
| `W` `A` `S` `D` / Mũi tên | **Joystick Analog Trái** | **Đi bộ mượt mọi hướng (`0` tiêu hao năng lượng)** |
| `Giữ Shift` | Nút bật/tắt **`CHẠY`** *(cạnh `AUTO`)* | **Chạy nhanh** (`0/s` trong Làng An Toàn · giảm `50%` khi thám hiểm · `100%` giao tranh) |
| `Space` | Nút **`💨 LƯỚT`** | **Chroma Dash** (tốn `10–15` tài nguyên) & kích *Chroma Dodge* hoàn `+18` tài nguyên + `+12%` Nộ `[Q]` |
| `Chuột Trái (LMB)` / `Giữ LMB` | Chạm / Giữ-kéo **`⚔ ĐÁNH`** | Đánh thường 3 nhịp / Vận sức Tụ Lực (*Just-Charge* ở nhịp vàng hoàn `-6` chi phí) |
| `E` hoặc `Chuột Phải (RMB)` | Chạm / Giữ-kéo **`✦ CHIÊU [E]`** | **Kỹ năng `[E]` & Tái kích hoạt `[E2]`** định hướng/chọn vùng *(kéo góc trên-phải để hủy trên Mobile)* |
| `Q` | Nút **`🔥 TUYỆT [Q]`** | Kích hoạt **Tuyệt Kỹ Class `[Q]`** khi đạt `100%` Nộ (xóa Vùng Tẩy Trắng Boss Phase 3) |
| `R` | Nút **`⟳ NẠP`** *(hiện khi cầm Nỏ)* | Nạp băng đạn Nỏ cho **Xạ Thủ Tinh Linh** *(Mobile có thêm nút `🎯 AUTO` Tự Ngắm)* |
| `F` | Nút **`🖐 MỞ`** | Tương tác NPC, Đài Class, Trụ Sắc Màu, Bia Ký, Rương, Nhặt đồ/Quà Đội `🎁`, Cứu đồng đội (`25s` CD), Chuyền Cờ, Mời Giao Dịch |
| `1` `2` `3` `4` | Chạm thanh Hotbar / nút Thuốc | Dùng nhanh Thuốc Máu `[1]`, Tốc Hành hồi `100%` tài nguyên & reset Lướt `[2]`, Cường Công `[3]`, Hộ Thuẫn/Dầu Phủ `[4]` |
| `C` / `Y` / `T` / `Z` | **Avatar HUD** / **😊** / **📍** / **`🎙`** | **Studio Danh Thiếp `[C]`**, **8 Emotes `[Y]`**, **6 Pings `[T]`**, **WebRTC Voice Chat `[Z]`** |
| `P` / `G` / `K` | **`COOP [P]`** / **`BANG [G]`** / **`GACHA [K]`** | **Co-op 2–4P & Phòng Công Khai `[P]`**, **Bang Hội `[G]`**, **Đài Gacha `[K]`** |
| `L` / `O` / `N` | **`THƯ [L]`** / **`Đ.DANH [O]`** / **`S.KIỆN [N]`** | **Hòm Thư `[L]`**, **Điểm Danh 7 Ngày `UTC+7` `[O]`**, **Sự Kiện & Gift Code `[N]`** |
| `I`/`B` · `J` · `M` · `H` · `V` · `F3` | **`TÚI [I]`** · **`SỔ [J]`** · **`MAP [M]`** · **`☰`** | Túi Đồ 4 Ô, Sổ Nhiệm Vụ, Bản Đồ 10 Vùng, Cẩm Nang, Ẩn/Hiện HUD, Telemetry `[F3]` & Camera Zoom (`-`/`=`/`0`) |

---

## 📣 Bộ Media, Press Kit & Kênh Truyền Thông (`marketing/`)

Toàn bộ ảnh Key Art, video 16:9 / 9:16 và tài liệu truyền thông đều quay 100% từ gameplay thực tế **`PIXTEL v4.7.2`** (**Zero AI Art/Video**):

| Tài Liệu / Media | Định Dạng / Nội Dung Chính | Đường Dẫn |
| :--- | :--- | :--- |
| **🎬 Rạp Trình Chiếu Video Trực Tuyến** | Xem trực tiếp đủ 5 video HD (`16:9` & `9:16`) kèm nhạc 16-bit & nút chuyển Hồi ngay trên trình duyệt | [`showcase.html`](https://trunglegit.github.io/PixTel/showcase.html) |
| **Trang Phát Hành (`v4.7.2`)** | Release Notes `v4.7.2` & lưu trữ bộ file gốc cho báo chí / reviewer | [`GitHub Release v4.7.2`](https://github.com/TrungLegit/PixTel/releases/tag/v4.7.2) |
| **Hồ Sơ Báo Chí Song Ngữ (EN + VI)** | Fact sheet `v4.7.2`, 5 Class & 5 Tài nguyên, 420 vật phẩm, 6 cơ chế Co-op & mục lục media | [`marketing/PRESS_KIT.md`](marketing/PRESS_KIT.md) |
| **Chiến Lược GTM & Playbook** | Định vị chống AI-slop, 4 chân dung người chơi, lịch 14 ngày & tracking `?room=` | [`marketing/CAMPAIGN_PLAYBOOK.md`](marketing/CAMPAIGN_PLAYBOOK.md) |
| **Copy Đa Nền Tảng** | [`Reddit & HN`](marketing/platforms/reddit-and-hn.md) · [`TikTok/Reels/Shorts`](marketing/platforms/tiktok-reels-shorts.md) · [`FB/Zalo/Discord VN`](marketing/platforms/facebook-zalo-discord-vn.md) · [`itch/YouTube/X/PH`](marketing/platforms/itch-youtube-x-producthunt.md) | [`marketing/platforms/`](marketing/platforms/) |
| **Key Art & OG Banner (`PNG` `v4.7.2`)** | OG Banner [`1200×630`](public/og-banner.png) (`506 KB`), YouTube Thumb [`1280×720`](marketing/assets/youtube-thumbnail-1280x720.png) (`659 KB`), itch.io Cover [`630×500`](marketing/assets/itch-cover-630x500.png) (`276 KB`), Social Collage [`1080×1080`](marketing/assets/social-square-1080x1080.png) (`580 KB`) | [`marketing/assets/`](marketing/assets/) |

---

## 💻 Chơi Online & Cài Đặt Local

### 1. Chơi Online & Tự Động Triển Khai
- **Chơi ngay trên Web:** **[https://pixtel.pages.dev/](https://pixtel.pages.dev/)** *(Mirror GitHub Pages: **[https://trunglegit.github.io/PixTel/](https://trunglegit.github.io/PixTel/)** · Trình chiếu Video: **[`/showcase.html`](https://trunglegit.github.io/PixTel/showcase.html)** · Wiki: **[`/wiki/`](https://pixtel.pages.dev/wiki/)** · Admin: `/admin`)*
- Pipeline GitHub Actions ([`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)) tự động chạy `check-secrets --strict`, `export:map-drops`, `build:wiki`, `typecheck`, `npm test` (`152/152` suites), `npm run build`, `copy-showcase-videos.mjs` và deploy trực tiếp lên **GitHub Pages** & **Cloudflare Pages** mỗi khi push lên `main`.

### 2. Chạy & Kiểm Thử Ở Máy Local
- Yêu cầu **Node.js v20+** (khuyến nghị `v22+`) và `npm`.

```bash
# 1. Clone repository từ GitHub
git clone https://github.com/TrungLegit/PixTel.git
cd PixTel

# 2. Cài đặt dependencies
npm install

# 3. Tạo file cấu hình cục bộ (tùy chọn Supabase / Dedicated Server)
cp .env.example .env

# 4. Chạy frontend Vite (http://127.0.0.1:5173/)
npm run dev

# 5. Chạy server REST + WebSocket ở terminal khác (tùy chọn, http://127.0.0.1:8787)
npm run server
```

Các lệnh kiểm thử, xuất dữ liệu & đóng gói trong [`package.json`](package.json):

```bash
npm run export:map-drops   # Xuất 95 bảng rơi vật phẩm ra public/data/map-drops.{json,csv}
npm run build:wiki         # Sinh catalog 420 items, changelog & SEO cho /wiki/
npm run typecheck          # Kiểm tra TypeScript cả client & server
npm test                   # Chạy trọn bộ 152/152 feature test suites tự động
npm run build              # Build production + PWA ra dist/ (0 circular chunk, 0 chunk >500kB)
npm run build:server       # Bundle server ra dist-server/coopServer.mjs
npm run deploy:check       # Kiểm định artifact dist/ & check-secrets --strict
```

Chi tiết hạ tầng Supabase, Cloudflare Pages, Render, backup và vận hành xem tại [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) và [docs/OPERATIONS.md](docs/OPERATIONS.md).

---

## 🏗️ Kiến Trúc & Cấu Trúc Dự Án

```text
PixTel/
├── .github/workflows/           # CI/CD deploy GitHub/Cloudflare Pages, server, backup & keepalive
├── index.html                   # Shell HTML, HUD Carved-Bronze, Co-op/Mobile layers & modals + OG metadata
├── admin.html                   # GameMaster Admin Dashboard tách bundle (admin-app)
├── wiki/index.html              # Bách Khoa Toàn Thư PIXTEL Wiki (/wiki/)
├── style.css                    # Theme Be Vietnam Pro + Pixelify Sans offline, font-scale & Mobile HUD
├── public/
│   ├── og-banner.png            # Social Open Graph banner 1200×630 v4.7.2 (100% live gameplay capture)
│   ├── manifest.webmanifest     # Cấu hình PWA cài đặt fullscreen trên Android / iOS
│   ├── sw.js                    # Service Worker cache PWA & /sfx/* (v4.6.3)
│   ├── _worker.js               # Cloudflare Pages edge routing (/admin, /wiki, GitHub sync)
│   ├── data/                    # map-drops.{json,csv}, wiki-catalog.json (420 items), wiki-changelog.json
│   └── licenses/                # Pixelify-Sans-OFL.txt
├── docs/
│   ├── media/                   # intro-cinematic.{mp4,gif}, gameplay-demo.{mp4,gif}, 3 chapter GIFs & 15 screenshots v4.7.2
│   ├── DEPLOYMENT.md            # Hướng dẫn triển khai Supabase, Cloudflare Pages, Render & backup
│   └── ...                      # BALANCE.md, MAILBOX_AND_ADMIN.md, OPERATIONS.md, wiki-guides/...
├── marketing/
│   ├── CAMPAIGN_PLAYBOOK.md     # Chiến lược ra mắt, 4 stunt, lịch 14 ngày & ma trận tài sản
│   ├── PRESS_KIT.md             # Hồ sơ báo chí song ngữ EN + VI (v4.7.2)
│   ├── platforms/               # Copy chuẩn nền tảng: Reddit/HN, TikTok/Reels/Shorts, FB/Zalo/Discord, itch/YT/X/PH
│   ├── videos/                  # Trailer 16:9 HD & 2 Vertical Shorts 9:16 (v4.7.2)
│   └── assets/                  # OG banner, YouTube thumbnail, itch.io cover, Social 1080×1080 collage
├── preview for devs/            # Nhật ký preview trực quan cho team
├── server/                      # REST API, Dedicated WebSocket Co-op (25s grace), Trade Escrow, Guilds, Mailbox, Events, Admin RBAC
├── supabase/                    # SQL migrations, RLS pgTAP tests & Edge Function pixtel-api
├── scripts/
│   ├── media/                   # Pipeline quay & dựng video/audio tự động (record_promo_suite, synth_pixtel_audio, compose_cards)
│   ├── production/              # Sinh icon Codixel 24×24 & atlas
│   └── ...                      # exportMapDrops.ts, buildWikiData.ts, build_rigged_enemies.ts, check-secrets.mjs
├── tests/                       # 152/152 feature test suites (Resource Curve, Ultra-HD Graphics, Intro 60fps, Grand Armory, Co-op, Wiki...)
└── src/
    ├── main.ts                  # Khởi chạy font offline, Canvas, ?cinema=1 hook, Onboarding & Service Worker
    ├── game.ts                  # Vòng lặp 60FPS (480×270), Contextual Energy, Quality Governor, Co-op Sync & Input
    ├── audio/                   # bgmSequencer.ts (6 lớp giao hưởng 64 bước) & chiptuneSynth.ts
    ├── data/                    # classes.ts (5 Class + 5 Tài Nguyên), grandArmory.ts, elementalArsenal.ts, items.ts (420), maps.ts (10), enemies.ts (27)...
    ├── graphics/                # Ultra-HD pixelfxHeroModels, 13-NPC PA1 npcModels, SkeletonRig 27 quái/boss, worldAtmosphere, 60fps loginScene, Dual-Grid tileRenderer
    ├── net/                     # protocol.ts, coopClient.ts (PeerJS + Cloud Relay + WS + 25s grace), voiceChatManager.ts, gameGatewayClient.ts, account/trade/guild/liveops
    ├── systems/                 # combat.ts (3-Phase Boss + Team Resonance), mobTactics.ts, attackSpeed.ts, coopActivities.ts (6 cơ chế), dungeonRooms.ts, forge/gacha/inventory
    ├── ui/                      # pixelUiKit, Login/ClassSelect, HUD, HeroProfileModal [C], InventoryModal [I], DialogueModal, Forge/Gacha/Coop/Chat/Guild/Trade/MobileTouchUI
    ├── vfx/                     # graphicsSafety.ts (VRAM & Intro gate), pixelfx engine (83/83 0-warning), fxAtlas & vfxManager (36-slot decals)
    ├── wiki/                    # Ứng dụng /wiki/ SPA tra cứu offline & live API
    └── admin/                   # Cổng quản trị GameMaster (/admin.html)
```

---

## 📜 Giấy Phép (License)

Dự án được phát hành theo giấy phép **MIT** — xem chi tiết tại [LICENSE](LICENSE). Bộ font **Be Vietnam Pro** & **Pixelify Sans Variable** được đóng gói nội bộ theo giấy phép **SIL Open Font License 1.1** ([OFL-1.1](public/licenses/Pixelify-Sans-OFL.txt) — chi tiết nguồn asset tại [docs/ASSET_SOURCES.md](docs/ASSET_SOURCES.md) & [docs/CREDITS.md](docs/CREDITS.md)).
