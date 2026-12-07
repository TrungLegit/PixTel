# PIXTEL v4.4.4 — Official Bilingual Press Kit & Fact Sheet (EN + VI)

> **100% Authentic Gameplay · Zero AI Art or AI Video · Pure TypeScript + Canvas 2D.**  
> Every screenshot, GIF, trailer, and 9:16 vertical clip linked in this press kit is recorded directly from live **PIXTEL v4.4.4** gameplay (`480×270` integer-scaled Canvas 2D), with soundtrack and SFX synthesized directly from PIXTEL's built-in Web Audio 16-bit chiptune engine (`BGM_TRACKS`) and CC0 `public/sfx/*.ogg`.

---

## Quick Navigation
- [Part I — English Press Kit & Fact Sheet](#part-i--english-press-kit--fact-sheet)
- [Part II — Hồ Sơ Báo Chí & Giới Thiệu Tiếng Việt](#part-ii--hồ-sơ-báo-chí--giới-thiệu-tiếng-việt)
- [Part III — Verified Media & Asset Catalog](#part-iii--verified-media--asset-catalog)

---

# Part I — English Press Kit & Fact Sheet

## 1. Fact Sheet

| Field | Details |
| :--- | :--- |
| **Title** | **PIXTEL** (`v4.4.4` — *Clean Monster-Kill Loot Curation & Gold Economy*) |
| **Genre** | 16-Bit Open-World Action RPG · Online Co-op (2–4 Players) |
| **Platforms** | Web Browser (PC Desktop & Mobile Twin-Stick PWA — **0 MB Install**) |
| **Play Live (Free)** | [`https://pixtel.pages.dev/`](https://pixtel.pages.dev/) |
| **Official Wiki** | [`https://pixtel.pages.dev/wiki/`](https://pixtel.pages.dev/wiki/) (`/wiki/`) |
| **Source Code & License** | [`https://github.com/TrungLegit/PixTel`](https://github.com/TrungLegit/PixTel) · **MIT License** |
| **Tech Stack** | TypeScript 5, Vite 6, Pure HTML5 Canvas 2D (`480×270` integer-scaled, `imageSmoothingEnabled = false`), `pixelfx` procedural 3D-rigged sprites, `codixel` `24×24` icon atlas & 4-dir `SkeletonRig` monsters/bosses, Web Audio API 16-bit chiptune synthesizer, Hybrid PeerJS WebRTC P2P + Supabase Realtime Cloud Relay + optional Node.js WebSocket server (`coopServer.ts`), Cloudflare Pages |
| **Languages** | Vietnamese (Primary In-Game & Wiki) · English Technical/Press Support |
| **Media Guarantee** | **100% Real In-Game Footage · Zero AI-Generated Images or Video** |

---

## 2. Elevator Pitch

**PIXTEL** is an open-source, zero-install 16-bit top-down Action RPG built in pure TypeScript and `480×270` Canvas 2D that runs instantaneously on PC and Mobile PWA. Players step into a desaturated world drained by *The Eraser*, ignite Color Pillars to restore lush 16-bit color waves in real time, master **5 distinct combat classes** with LoL-style directional/zone `[E]` skillshots and **9 elements (`28+1` cross-player reactions)**, and drop **2–4 friends** into one room via a single `?room=CODE` link—tackling **6 party-scaled Co-op puzzles**, **10 progressive maps**, **8 bosses**, and a living town square full of animated nameplates, running ribbons, Escrow trading, Guilds, and 20 offbeat achievements.

---

## 3. Core Features (`v4.4.4` Verified Against Source Code)

### 3.1. Five Playable Classes & Skillshot Combat (Zero Stamina Wheel)
All 5 classes start with their signature weapon equipped, **cooldown-based Dash (`[Space]`) with zero stamina drain**, charged attacks (`Just-Charge` timing window), Overdrive Ultimates (`[Q]`), and LoL-style directional or zone-targeted `[E]` abilities (mouse-cursor aim on PC, drag-to-aim & top-right cancel on Mobile):
1. **Prism Knight (*Vệ Binh Lăng Kính*):** Sword & Shield (`Kiếm Khiên Khởi Nguyên`), `Prism` affinity. `[E]` *Xung Kích Khiên Lăng Kính* directional shield dash + 1.0s barrier + piercing prism beam; `[Q]` *Bão Kiếm Ánh Sáng*.
2. **Chroma Mage (*Pháp Sư Sắc Độ*):** Staff (`Trượng Tinh Thể Khởi Nguyên`), `Chroma` affinity, cycles 5 elements on LMB. `[E]` *Tinh Trận Bùng Nổ* zone-targeted crystal vortex (pulls, roots, detonates, grants kite speed); `[Q]` *Mưa Thiên Thạch Thất Sắc*.
3. **Bit Rogue (*Sát Thủ Điểm Ảnh*):** Twin Daggers (`Song Đao Ảnh Tốc`), `Void` affinity, fastest dash CD (`0.95s`). `[E]` *Ảnh Kích Hồi Đao* Hit & Run directional dash-slash with delayed shadow detonation mark + escape speed; `[Q]` *Phân Thân Ảo Ảnh*.
4. **Pixel Tinker (*Kỹ Sư Mạch Sáng*):** Particle Cannon (`Pháo Hạt Khởi Nguyên`), `Volt` affinity, attacks heal & overclock own turrets. `[E]` *Triển Khai Pháo Xung Kích* zone-targeted turret deploy with EMP knockback + Ziggs-style self-bounce if placed near feet; `[Q]` *Drone Sắc Độ Quá Tải*.
5. **Chroma Ranger (*Xạ Thủ Tinh Linh*):** **8 distinct Bow & Crossbow branches** (`Shortbow`, `Recurve Bow`, `Longbow`, `Elemental Bow`, `Light`, `Repeating`, `Heavy`, `Precision Crossbow`), starter *Cung Gió Tinh Linh*, Crossbow **`[R]` magazine reload**, `[E]` *Lộn Gió Bắn Xuyên* (Quickstep evade + piercing directional arrow + empowered follow-up), `[Q]` *Chromatic Hunt*, Precision Combo (`0..6`), and rotating **Boss Weak-Point** shots.

### 3.2. Gear, Loot Curation & Gold Economy (`v4.4.4`)
- **4 Equipment Slots (`Weapon`, `Helmet`, `Armor`, `Accessory`) + 4 Smart Potion Hotkeys (`[1]..[4]`):** Streamlined Carved-Bronze paper-doll slots without boot clutter; compact 7–9 column Inventory `[I]` with quick compare badges (`▲`), class filter, and double-click equip.
- **220 Total Items (`public/data/wiki-catalog.json`):** Includes **26 Elemental Arsenal** items (`Lv.4–24`, innate `+0` elements + **15 combat passives** + 2 3-piece aura sets: *Bộ Hải Triều Phong Lôi* and *Bộ Cực Hàn Chân Không*), **16 core Exotics** (+ 2 Ranger Exotics), and **8 Hidden Relics** (+ class variants).
- **Clean Monster-Kill Loot Curation (`curateMonsterKillDrops()`):** Regular mobs drop at most `2` distinct piles, mini-bosses `3`, and bosses `5`. Off-class standard weapons smartly remap to the active class or auto-convert into Gold, stackables merge, and drops show real item names + coin clusters instead of generic `LOOT!` popups.
- **Meaningful Gold (`G`) Sinks:** +35–45% Gold from monsters/bosses; **Merchant Mira** sells 4 basic crafting materials plus **two 5-minute Combat Blessings** (*Săn Báu* `120G`: `+15% ATK, +10% SPD, +10% Crit, +25% Gold drops` & *Pháo Đài* `100G`: `+25% DEF, 12s Shield, 100% HP heal`); **`💰 MUA CHÌA`** buys Seasonal Gacha Keys directly with Gold (`180G–780G`) inside `#modal-gacha`; clicking `#hud-gold` opens an interactive **Gold Utility Guide**.
- **Prism Forge (`Kael`):** `+0 → +10` enhancement with Pity insurance, `+1` random substats, **`+5` 8-Pigment Elemental Infusion**, RNG item-sacrifice altar, and `+10` *Prismatic Awakening*.

### 3.3. 9 Elements (`28+1` Reactions), 10 Maps & 8 Bosses
- **9 Elements:** `Fire (Hỏa)`, `Ice (Băng)`, `Nature (Mộc)`, `Volt (Lôi)`, `Void (Hư Không)`, `Chroma (Sắc Độ)`, `Wind (Gió)`, `Quake (Chấn Động)`, and `Prism (Lăng Kính)`. Every pair among the 8 infusable elements triggers one of **28 pairwise Elemental Reactions** (with `0.85s` ICD), plus **1 universal Prism rule** (*Khúc Xạ Cầu Vồng* — refracts peak effects without erasing the primer aura + launches 3 homing beams), cross-triggered across teammates.
- **10 Progressive Maps & 8 Sealed Portals:** *Thị Trấn Khởi Nguyên* (`town`, Safe Zone) + 8 combat maps (*Đồng Cỏ Xám*, *Bãi Biển San Hô*, *Rừng Thạch Anh*, *Đầm Lầy Mù Sương*, *Hầm Mỏ Hổ Phách*, *Núi Lửa Tro Đỏ*, *Hang Băng Lam*, *Phế Tích Vô Sắc*) + 5-room **`Bí Cảnh Đền Thờ Vô Sắc` (`dungeon_sanctum`)** across Tiers I–III, plus **10 Regional Specialist NPCs** (+3 Origin Town NPCs).
- **8 Bosses (`SkeletonRig` 4-Dir Animations):** *XING WARDEN*, *BEACH WARDEN*, *BLIGHT PRISM*, *MARSH BLIGHT*, *GILDED NULL*, *VOLCANO NULL*, *FROST NULL*, and 3-phase World Boss **THE ERASER**, plus rare dungeon treasure beast **`Khô Gà Shisa`** (`+45%` bonus EXP, `+75%` bonus Gold, `+2` bonus loot rolls).

### 3.4. Hybrid Co-op (2–4P) & 6 Party-Scaled Puzzles
- **Zero-Barrier Hybrid Networking:** Runs **PeerJS WebRTC P2P + automatic Supabase Realtime Cloud Relay** (works across 4G and symmetric CG-NAT firewalls without opening ports) alongside an optional low-latency Node.js WebSocket server (`npm run server`).
- **1-Tap Invites & Clutch Teamwork:** Share `?room=CODE` URLs; downed teammates enter a 20s state (`🆘`) and can be revived with **`[F]`** (35% HP, 60s rescuer CD); **Instanced Loot** per player plus **Anti-Dupe Shared Loot Parcels (`🎁`)** arbitrated atomically by the Host.
- **6 Co-op Mechanics (`coopActivities.ts`, scaling automatically for `1..4` players):**
  1. `elemental_pads` — *Ô Nguyên Tố Mở Phong Ấn*: Simultaneous elemental pad lock to break the seal.
  2. `logic_circuit` — *Giải Đố Mạch Cổ Ngữ*: Linked XOR / Lights-Out rune pillars.
  3. `pattern_puzzle` — *Xếp Hình Ma Trận 3×3*: Synchronized 3×3 crystal pattern matching.
  4. `obby_gauntlet` — *Vượt Chướng Ngại Vật Laser Obby*: Teammates hold wind relays to suppress crimson lasers while runners sprint to the Prism Goal.
  5. `hold_base` — *Giữ Căn Cứ Lăng Kính*: Defend the central Prism Core across 3 enemy waves.
  6. `capture_flag` — *Cướp Cờ Tinh Thể*: Grab the crystal banner, pass it to allies with `[F]`, and escort it home.

### 3.5. Living Community, Customization & LiveOps
- **Calling Card Studio (`[C]`):** 4-tab studio featuring **16 pixel avatars**, custom `#Tagname`, `About Me` (`🎲` quote generator), **6 banners**, **8 animated overhead Co-op Nameplates**, **9 world-space Running Ribbons & Footstep Trails**, **4 Finisher Crests**, and **20 Creative/Secret Achievements** (such as *Bắt Gió Giữa Trời* — pressing `[F]` 7 times at nothing, *Đi Chợ Ngắm Đồ Khi Cháy Túi* — shopping with `< 25G`, and *Chạm Trán Linh Thú Kỳ Dị* — claiming *Khô Gà Shisa*).
- **Real-Time Social & Economy:** Multi-tab Chat (`All/Party/World/Guild`), **8 overhead Emotes (`[Y]`)**, **6 Tactical Pings (`[T]`)**, cross-platform **WebRTC Voice Chat (`[Z]` Push-to-Talk / Mute / Listen-only + VAD halo)**, **Server-Authoritative 2-Way Escrow Trade** (`offerRevision` lock, 30s grace), **Guilds (`[G]`)** (4 roles, Guild Vault, `UTC+7` Weekly Missions, Rankings), **Mailbox (`[L]`)**, **7-Day `UTC+7` Attendance (`[O]`)**, and **Live Events & Gift Codes (`[N]`)**.

---

# Part II — Hồ Sơ Báo Chí & Giới Thiệu Tiếng Việt

## 1. Bảng Thông Tin Nhanh (Fact Sheet)

| Hạng mục | Thông tin chi tiết |
| :--- | :--- |
| **Tên game** | **PIXTEL** (`v4.4.4` — *Tinh Gọn Loot Hạ Quái & Kinh Tế Vàng*) |
| **Thể loại** | Nhập vai Hành động Thế giới mở 16-bit · Co-op Online 2–4 Người |
| **Nền tảng** | Trình duyệt Web (PC & Mobile Twin-Stick PWA — **0 MB cài đặt**) |
| **Link Chơi Ngay** | [`https://pixtel.pages.dev/`](https://pixtel.pages.dev/) |
| **Bách Khoa Toàn Thư** | [`https://pixtel.pages.dev/wiki/`](https://pixtel.pages.dev/wiki/) |
| **Mã nguồn & Giấy phép** | [`https://github.com/TrungLegit/PixTel`](https://github.com/TrungLegit/PixTel) · **MIT License** |
| **Công nghệ lõi** | TypeScript 5, Vite 6, HTML5 Canvas 2D thuần (`480×270` integer-scaled, tắt làm mờ), `pixelfx`, `codixel` (`24×24` icon & `SkeletonRig` 27 quái/boss 4 hướng), Web Audio API 16-bit chiptune, Hybrid PeerJS WebRTC P2P + Supabase Realtime Cloud Relay + Node.js WS |
| **Cam kết hình ảnh & âm thanh** | **100% Quay trực tiếp từ gameplay thật PIXTEL v4.4.4 · Không dùng ảnh/video AI · Âm thanh tổng hợp trực tiếp từ chiptune trong game** |

## 2. Điểm Nhấn Nổi Bật (Phiên bản `v4.4.4`)

- **Chơi ngay bằng 1 đường link — 0 MB cài đặt:** Chạy mượt trên trình duyệt PC và cài như app toàn màn hình (PWA) trên iOS/Android với cụm điều khiển Twin-Stick + kéo ngắm chiêu `[E]` kiểu Tốc Chiến.
- **5 Hệ Phái với chiêu `[E]` định hướng/chọn vùng & Lướt hồi chiêu (không còn vòng thể lực):**
  - *Vệ Binh Lăng Kính* (`Kiếm Khiên Khởi Nguyên`), *Pháp Sư Sắc Độ* (`Trượng Tinh Thể Khởi Nguyên`), *Sát Thủ Điểm Ảnh* (`Song Đao Ảnh Tốc`), *Kỹ Sư Mạch Sáng* (`Pháo Hạt Khởi Nguyên`), và **Xạ Thủ Tinh Linh** (`Cung Gió Tinh Linh`, **8 nhánh Cung/Nỏ**, nạp đạn `[R]`, *Lộn Gió Bắn Xuyên*, bắn Điểm Yếu Boss).
- **4 Ô Trang Bị gọn gàng + 220 Vật Phẩm + Tinh Gọn Loot `v4.4.4`:** `Vũ Khí`, `Mũ`, `Giáp`, `Nhẫn` cùng 26 món *Elemental Arsenal* (`Lv.4–24` mang nguyên tố gốc ngay từ `+0` & 15 nội tại chiến đấu), 16 Exotic, 8 Cổ Vật Ẩn; quái thường chỉ rơi tối đa `2` món / Mini-Boss `3` / Boss `5`, đồ thừa hoặc lệch Class tự quy đổi ra Vàng hoặc chuyển sang đúng Class đang chơi; Mira mở bán nguyên liệu rèn + **2 Chúc Phúc 5 phút** (*Săn Báu +25% Vàng* `120G`, *Pháo Đài* `100G`), mua **Chìa Rương Gacha bằng Vàng** (`180G–780G`) và bấm `#hud-gold` mở bảng **Công Dụng Của Vàng**.
- **9 Nguyên Tố (`28+1` Phản Ứng Kép) · 10 Bản Đồ · 8 Boss · Thánh Điện 5 Phòng:** Hỗ trợ kích nổ phản ứng chéo giữa các đồng đội, mở 8 Cổng Niêm Phong leo thang, chinh phục 8 Thủ Lĩnh (gồm World Boss *The Eraser*) và săn linh thú **`Khô Gà Shisa`** (`+45% EXP`, `+75% Vàng`, `+2 lượt rơi đồ`).
- **Co-op 2–4 Người (`?room=CODE`) + 6 Cơ Chế Giải Đố Tự Co Giãn (`1..4P`):** Chạy xuyên mạng 4G/CG-NAT qua PeerJS + Supabase Cloud Relay; cứu đồng đội `[F]`, thả đồ cho bạn **`🎁 THẢ CHO ĐỘI`** chống nhân bản 100%, cùng nhau giải *Ô Nguyên Tố*, *Mạch Cổ Ngữ XOR*, *Ma Trận 3×3*, *Vượt Laser Obby*, *Giữ Căn Cứ 3 Đợt*, và *Cướp & Chuyền Cờ `[F]`*.
- **Cộng Đồng Sống Động:** **Studio Danh Thiếp `[C]`** (16 avatar pixel, `#Tagname`, `About Me`, 8 Bảng Tên động trên đầu, 9 Dải Lụa/Vệt Chạy thế giới thật, 4 Ấn Nổ, **20 Ấn Ký Vinh Danh** gồm *Bắt Gió Giữa Trời*, *Đi Chợ Ngắm Đồ Khi Cháy Túi*, *Kiểm Định Trọng Lực Mặt Đất*, *Chạm Trán Linh Thú Kỳ Dị*), Chat `[Tổng/Tổ Đội/Khu Vực/Bang Hội]`, 8 Emotes `[Y]`, 6 Pings `[T]`, Voice Chat `[Z]`, Giao Dịch Escrow 2 chiều, Bang Hội `[G]`, Hòm Thư `[L]`, Điểm Danh 7 Ngày `UTC+7` `[O]` và Sự Kiện/Gift Code `[N]`.

---

# Part III — Verified Media & Asset Catalog

All media files below are produced from real live Chromium capture of PIXTEL v4.4.4 (zero AI art or AI video).

### Videos & Animated GIFs

| Asset | Relative Link | Format & Spec | Usage |
| :--- | :--- | :--- | :--- |
| Official Trailer (16:9) | [`./videos/pixtel-trailer-youtube-16x9.mp4`](./videos/pixtel-trailer-youtube-16x9.mp4) | `1280×720` H.264 + AAC · `51.77s` (`11.24 MB`, 30fps) | YouTube, X, press embeds |
| Gameplay Demo Video | [`../docs/media/gameplay-demo.mp4`](../docs/media/gameplay-demo.mp4) | `1280×720` H.264 + AAC · `51.77s` (`9.58 MB`, 30fps) | README, HN, Reddit, itch.io |
| Gameplay Highlight GIF | [`../docs/media/gameplay-demo.gif`](../docs/media/gameplay-demo.gif) | `640×360` GIF · `16.0s` (`3.82 MB`, 5-act reel) | README hero, Product Hunt, itch.io |
| Co-op Combat & Boss GIF | [`../docs/media/coop-combat-boss.gif`](../docs/media/coop-combat-boss.gif) | `640×360` GIF · `6.78s` (`2.69 MB`) | Combat pillar, Facebook, Reddit |
| Co-op 6 Puzzles GIF | [`../docs/media/coop-puzzles.gif`](../docs/media/coop-puzzles.gif) | `640×360` GIF · `11.70s` (`1.15 MB`) | Puzzle pillar, `r/CoOpGaming`, X |
| Living Community GIF | [`../docs/media/community-hub.gif`](../docs/media/community-hub.gif) | `640×360` GIF · `8.55s` (`2.68 MB`) | Community pillar, Facebook, Discord |
| Vertical Short: Co-op Puzzles | [`./videos/pixtel-short-coop-puzzles-9x16.mp4`](./videos/pixtel-short-coop-puzzles-9x16.mp4) | `720×1280` H.264 + AAC · `13.93s` (`1.29 MB`, 30fps) | TikTok, Reels, YT Shorts |
| Vertical Short: Community Vibe | [`./videos/pixtel-short-community-vibe-9x16.mp4`](./videos/pixtel-short-community-vibe-9x16.mp4) | `720×1280` H.264 + AAC · `14.33s` (`2.26 MB`, 30fps) | TikTok, Reels, YT Shorts |

### Banners, Covers & Thumbnails

| Asset | Relative Link | Dimensions | Usage |
| :--- | :--- | :--- | :--- |
| Open Graph Social Banner | [`../public/og-banner.png`](../public/og-banner.png) / [`./assets/og-banner-1200x630.png`](./assets/og-banner-1200x630.png) | `1200×630` PNG (`508 KB`) | Discord Embed, OG tags, Product Hunt |
| YouTube Thumbnail | [`./assets/youtube-thumbnail-1280x720.png`](./assets/youtube-thumbnail-1280x720.png) | `1280×720` PNG (`691 KB`) | YouTube Trailer, itch.io poster |
| itch.io / GameJolt Cover | [`./assets/itch-cover-630x500.png`](./assets/itch-cover-630x500.png) | `630×500` PNG (`264 KB`) | Storefront cover art |
| Social Square Collage | [`./assets/social-square-1080x1080.png`](./assets/social-square-1080x1080.png) | `1080×1080` PNG (`613 KB`) | Instagram, Facebook, Zalo posts |

### Live Screenshots (`docs/media/`)

| Screenshot | Relative Link | What It Shows |
| :--- | :--- | :--- |
| Bleached / Restored Wave | [`../docs/media/combat-color-wave.png`](../docs/media/combat-color-wave.png) | `1280×720` — Real-time world color restoration & combat action |
| 4P Co-op Boss Raid | [`../docs/media/coop-boss-raid.png`](../docs/media/coop-boss-raid.png) | `1280×720` — 4-player Boss fight, reactions & clean v4.4.4 drops |
| 6 Co-op Puzzles | [`../docs/media/coop-puzzles.png`](../docs/media/coop-puzzles.png) | `1280×720` — Glowing elemental pads / laser obby / XOR runes |
| Living Community Town | [`../docs/media/community-town.png`](../docs/media/community-town.png) | `1280×720` — Town Square with Nameplates, Ribbons, Guild `[PRISM]`, Emotes & Chat |
| Calling Card Studio `[C]` | [`../docs/media/calling-card-studio.png`](../docs/media/calling-card-studio.png) | `1280×720` — 4-tab studio, 60FPS preview, 16 avatars & 20 Achievements |
| Mobile Twin-Stick PWA | [`../docs/media/mobile-twin-stick.png`](../docs/media/mobile-twin-stick.png) | `844×390` — Touch joystick, drag-to-aim `[E]` & slim mobile HUD |
| Compact Inventory `[I]` | [`../docs/media/inventory.png`](../docs/media/inventory.png) | `1280×720` — 4 Equipment Slots (`Weapon/Helmet/Armor/Accessory`) + compact bag |
| World Map `[M]` | [`../docs/media/world-map.png`](../docs/media/world-map.png) | `1280×720` — 10-Map progression, 8 Sealed Portals & Fast Travel |

---

## Press & Creator Contact
- **Play & Test Live:** [`https://pixtel.pages.dev/`](https://pixtel.pages.dev/)
- **Source & Issues:** [`https://github.com/TrungLegit/PixTel`](https://github.com/TrungLegit/PixTel)
- **Usage Rights:** Creators, journalists, streamers, and portals may freely capture, remix, clip, and embed all assets in `docs/media/` and `marketing/` with attribution to **PIXTEL (`https://pixtel.pages.dev/`)**.
