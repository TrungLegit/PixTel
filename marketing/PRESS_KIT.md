# PIXTEL v4.7.2 — Official Bilingual Press Kit & Fact Sheet (EN + VI)

> **100% Authentic Gameplay · Zero AI Art or AI Video · Pure TypeScript + Canvas 2D.**  
> Every screenshot, GIF, trailer, intro clip, and 9:16 vertical short linked in this press kit is recorded directly from live **PIXTEL v4.7.2** gameplay (`480×270` integer-scaled Canvas 2D), with soundtrack and SFX synthesized directly from PIXTEL's built-in Web Audio 16-bit chiptune & 6-layer orchestral engine (`BGM_TRACKS`) and CC0 `public/sfx/*.ogg`.

---

## Quick Navigation
- [Part I — English Press Kit & Fact Sheet](#part-i--english-press-kit--fact-sheet)
- [Part II — Hồ Sơ Báo Chí & Giới Thiệu Tiếng Việt](#part-ii--hồ-sơ-báo-chí--giới-thiệu-tiếng-việt)
- [Part III — Verified Media & Asset Catalog (`v4.7.2`)](#part-iii--verified-media--asset-catalog-v472)

---

# Part I — English Press Kit & Fact Sheet

## 1. Fact Sheet

| Field | Details |
| :--- | :--- |
| **Title** | **PIXTEL** (`v4.7.2` — *Ultra-HD 16-Bit Overhaul · 60 FPS 4-Beat Intro · Grand Armory 420 Items · Rebalanced 5-Class Energy Curve*) |
| **Genre** | 16-Bit Open-World Action RPG · Online Co-op (2–4 Players) |
| **Platforms** | Web Browser (PC Desktop & Mobile Twin-Stick PWA — **0 MB Install**) |
| **Play Live (Free)** | [`https://pixtel.pages.dev/`](https://pixtel.pages.dev/) · Mirror: [`https://trunglegit.github.io/PixTel/`](https://trunglegit.github.io/PixTel/) |
| **Official Wiki** | [`https://pixtel.pages.dev/wiki/`](https://pixtel.pages.dev/wiki/) (`/wiki/`) |
| **Watch HD Videos Online** | [`https://trunglegit.github.io/PixTel/showcase.html`](https://trunglegit.github.io/PixTel/showcase.html) *(Stream in-browser, zero download)* |
| **GitHub Release Archive** | [`https://github.com/TrungLegit/PixTel/releases/tag/v4.7.2`](https://github.com/TrungLegit/PixTel/releases/tag/v4.7.2) |
| **Source Code & License** | [`https://github.com/TrungLegit/PixTel`](https://github.com/TrungLegit/PixTel) · **MIT License** |
| **Tech Stack** | TypeScript 5, Vite 6, Pure HTML5 Canvas 2D (`480×270` integer-scaled, `imageSmoothingEnabled = false`), `pixelfx` Ultra-HD 3D-rigged sprites & non-circular VFX (`83/83` 0-warning), `codixel` `24×24` icon atlas & 4-dir `SkeletonRig` monsters/bosses, 3-tier VRAM Quality Governor, Web Audio API 6-layer 16-bit synthesizer, Hybrid PeerJS WebRTC P2P + Supabase Realtime Cloud Relay + optional Node.js WebSocket server (`25s` rejoin grace), Cloudflare & GitHub Pages |
| **Automated Test Coverage** | **152/152 Feature & Regression Suites PASS** |
| **Media Guarantee** | **100% Real In-Game Footage · Zero AI-Generated Images or Video** |

---

## 2. Elevator Pitch

**PIXTEL** is an open-source, zero-install Ultra-HD 16-bit top-down Action RPG built in pure TypeScript and `480×270` Canvas 2D that launches instantly on PC and Mobile PWA. Opening with a zero-stall **60 FPS 4-Beat Cinematic Intro** pitting all 5 heroes against *The Eraser*, players step into a bleached world, ignite Color Pillars to unleash real-time 16-bit color waves, master **5 distinct MMORPG × MOBA classes** (each with bespoke passives, `[E]`/`[E2]` recasts, 7-state Strafe & Kite animations, and a rebalanced custom resource bar where **walking costs 0 energy and Safe Town sprinting is free**), hunt **420 items (`366` gear · `196` weapons)** across **10 maps, 13 PA1 NPCs, and 8 3-phase Raid Bosses**, and drop **2–4 friends** into a live room via `?room=CODE` for **6 party-scaled Co-op puzzles**, Team Resonance combos, Escrow trading, Guilds, and Calling Cards.

---

## 3. Core Highlights (`v4.7.2` Verified Against Source Code)

- **Zero-Stall 60 FPS 4-Beat Cinematic Intro (`v4.7.1`):** 7.4s 16-bit pixel intro (`0` longtasks, `p95 = 16.7ms`) featuring a Bayer 1px Milky Way, Aethel Crystal, 5 Heroes charging in V-formation, Ultra-HD **THE ERASER** clashing against a 9-Color Prism Beam, and seamless transition directly into the Login backdrop.
- **Ultra-HD Pixel Art & Crash-Proof VRAM (`v4.7.0`):** 3D rim-lighting + Codixel selective outlines across 7 distinct armor shapes, 196 weapons (8 Bow/Crossbow branches, 158 innate elements, 5 cursed weapons), **13/13 PA1 NPCs** with 4-frame breathing/blinking & live portraits, **27 rigged mobs/bosses**, 10-map `WorldAtmosphereSystem`, 36-slot Ground Impact Decals, non-circular `pixelfx` VFX, and an automatic 3-tier Quality Governor with VRAM eviction.
- **5 Classes, Rebalanced Custom Resources & Zero-Drain Walking (`v4.5.0–v4.7.2`):**
  - *Prism Knight (`TL` 120 +3/lv)*, *Chroma Mage (`ML` 150 +4/lv)*, *Bit Rogue (`NN` 110 +2/lv)*, *Pixel Tinker (`ĐN` 130 +3/lv, +40% regen near turrets)*, and *Chroma Ranger (`TT` 120 +3/lv, 8 Bow/Crossbow branches + `[R]` reload)*.
  - Normal walking costs **`0` energy** on PC & Mobile (explicit `CHẠY` toggle pill on Mobile); Safe Town sprinting is **100% FREE with `2.0×` regen**; out-of-combat open-world sprinting costs **`50%` with `1.5×` regen** (`60–73s` continuous sprint).
- **Grand Armory `420` Items (`366` Gear · `19` Sets · `135` Forge Recipes):** 4 clean slots (`Weapon/Helmet/Armor/Accessory`), 29 live item passives, Clean Monster-Kill Loot Curation, meaningful Gold sinks (Mira Blessings + Gacha Keys by Gold), and Pixel-Icon Forge (`+0 → +10`, Pity `+20%/+25%`, `+5` 8-Element Infusion).
- **Resilient 2–4P Co-op & Living Community:** Hybrid PeerJS + Supabase Cloud Relay + Dedicated WS (`25s` rejoin grace, Public Room Browser `[P]`), **Team Resonance** (`+8%` elemental burst & `+5%` Overdrive), `25s` CD `[F]` Revive, **6 party-scaled Co-op puzzles**, **Calling Card Studio `[C]`** (16 avatars, 8 Nameplates, 9 Trails, 20 Achievements), Voice `[Z]`, Escrow Trade, Guilds `[G]`, and LiveOps (`[L]/[O]/[N]`).

---

# Part II — Hồ Sơ Báo Chí & Giới Thiệu Tiếng Việt

## 1. Bảng Thông Tin Nhanh (Fact Sheet)

| Hạng mục | Thông tin chi tiết |
| :--- | :--- |
| **Tên game** | **PIXTEL** (`v4.7.2` — *Đồ Họa Ultra-HD · Intro 60 FPS · Đại Kho 420 Vật Phẩm · Cân Bằng Năng Lượng 5 Class*) |
| **Thể loại** | Nhập vai Hành động Thế giới mở 16-bit · Co-op Online 2–4 Người |
| **Nền tảng** | Trình duyệt Web (PC & Mobile Twin-Stick PWA — **0 MB cài đặt**) |
| **Link Chơi Ngay** | [`https://pixtel.pages.dev/`](https://pixtel.pages.dev/) · Mirror: [`https://trunglegit.github.io/PixTel/`](https://trunglegit.github.io/PixTel/) |
| **Xem Video HD Trực Tuyến** | [`https://trunglegit.github.io/PixTel/showcase.html`](https://trunglegit.github.io/PixTel/showcase.html) *(Phát trực tiếp, không cần tải)* |
| **Bách Khoa Toàn Thư** | [`https://pixtel.pages.dev/wiki/`](https://pixtel.pages.dev/wiki/) |
| **Trang Release (`v4.7.2`)** | [`https://github.com/TrungLegit/PixTel/releases/tag/v4.7.2`](https://github.com/TrungLegit/PixTel/releases/tag/v4.7.2) |
| **Mã nguồn & Giấy phép** | [`https://github.com/TrungLegit/PixTel`](https://github.com/TrungLegit/PixTel) · **MIT License** |
| **Kiểm định tự động** | **152/152 Feature & Regression Test Suites PASS** (`0` lỗi typecheck, `0` circular chunk) |
| **Cam kết hình ảnh & âm thanh** | **100% Quay trực tiếp từ gameplay thật PIXTEL v4.7.2 · Không dùng ảnh/video AI · Nhạc giao hưởng 16-bit & SFX tổng hợp trực tiếp từ game** |

---

# Part III — Verified Media & Asset Catalog (`v4.7.2`)

All media files below are produced from real live Chromium capture of **PIXTEL v4.7.2** (zero AI art or AI video).

### Videos & Animated GIFs

| Asset | Stream Online (No Download) | Repo / Raw File | Format & Spec | Usage |
| :--- | :--- | :--- | :--- | :--- |
| Gameplay Demo Video (`v4.7.2`) | [▶ Watch Online](https://trunglegit.github.io/PixTel/showcase.html?v=gameplay) | [`../docs/media/gameplay-demo.mp4`](../docs/media/gameplay-demo.mp4) | `1280×720` H.264 + AAC · `57.77s` (`11.44 MB`, 30fps) | README, HN, Reddit, itch.io |
| Official Trailer 16:9 (`v4.7.2`) | [▶ Watch Online](https://trunglegit.github.io/PixTel/showcase.html?v=trailer) | [`./videos/pixtel-trailer-youtube-16x9.mp4`](./videos/pixtel-trailer-youtube-16x9.mp4) | `1280×720` H.264 + AAC · `57.77s` (`11.40 MB`, 30fps) | YouTube, X, press embeds |
| 60 FPS 4-Beat Cinematic Intro | [▶ Watch Online](https://trunglegit.github.io/PixTel/showcase.html?v=intro) | [`../docs/media/intro-cinematic.mp4`](../docs/media/intro-cinematic.mp4) | `1280×720` H.264 + AAC · `7.80s` (`4.49 MB`, 30fps) | Intro showcase, social teaser |
| Vertical Short: Co-op Puzzles | [▶ Watch 9:16 Online](https://trunglegit.github.io/PixTel/showcase.html?v=puzzles) | [`./videos/pixtel-short-coop-puzzles-9x16.mp4`](./videos/pixtel-short-coop-puzzles-9x16.mp4) | `720×1280` H.264 + AAC · `14.23s` (`1.57 MB`, 30fps) | TikTok, Reels, YT Shorts |
| Vertical Short: Community & 420 Items | [▶ Watch 9:16 Online](https://trunglegit.github.io/PixTel/showcase.html?v=community) | [`./videos/pixtel-short-community-vibe-9x16.mp4`](./videos/pixtel-short-community-vibe-9x16.mp4) | `720×1280` H.264 + AAC · `15.37s` (`3.36 MB`, 30fps) | TikTok, Reels, YT Shorts |
| Gameplay Highlight GIF | Inline in README | [`../docs/media/gameplay-demo.gif`](../docs/media/gameplay-demo.gif) | `640×360` GIF · `16.85s` (`3.84 MB`, 6-act reel) | README hero, Product Hunt, itch.io |
| 4-Beat Intro GIF | Inline in README | [`../docs/media/intro-cinematic.gif`](../docs/media/intro-cinematic.gif) | `640×360` GIF · `7.80s` (`2.46 MB`) | Intro pillar, Reddit, X |
| Co-op Combat & Boss GIF | Inline in README | [`../docs/media/coop-combat-boss.gif`](../docs/media/coop-combat-boss.gif) | `640×360` GIF · `6.84s` (`2.31 MB`) | Combat pillar, Facebook, Reddit |
| Mobile Twin-Stick PWA GIF | Inline in README | [`../docs/media/mobile-gameplay.gif`](../docs/media/mobile-gameplay.gif) | `640×360` GIF · `4.66s` (`2.39 MB`) | Mobile showcase, README |
| Co-op 6 Puzzles GIF | Inline in README | [`../docs/media/coop-puzzles.gif`](../docs/media/coop-puzzles.gif) | `640×360` GIF · `12.00s` (`1.32 MB`) | Puzzle pillar, `r/CoOpGaming`, X |
| Living Community GIF | Inline in README | [`../docs/media/community-hub.gif`](../docs/media/community-hub.gif) | `640×360` GIF · `9.17s` (`2.36 MB`) | Community pillar, Facebook, Discord |

### Banners, Covers & Thumbnails (`v4.7.2`)

| Asset | Relative Link | Dimensions | Usage |
| :--- | :--- | :--- | :--- |
| Open Graph Social Banner | [`../public/og-banner.png`](../public/og-banner.png) / [`./assets/og-banner-1200x630.png`](./assets/og-banner-1200x630.png) | `1200×630` PNG (`506 KB`) | Discord Embed, OG tags, Product Hunt |
| YouTube Thumbnail | [`./assets/youtube-thumbnail-1280x720.png`](./assets/youtube-thumbnail-1280x720.png) | `1280×720` PNG (`659 KB`) | YouTube Trailer, itch.io poster |
| itch.io / GameJolt Cover | [`./assets/itch-cover-630x500.png`](./assets/itch-cover-630x500.png) | `630×500` PNG (`276 KB`) | Storefront cover art |
| Social Square Collage | [`./assets/social-square-1080x1080.png`](./assets/social-square-1080x1080.png) | `1080×1080` PNG (`580 KB`) | Instagram, Facebook, Zalo posts |

### Live Screenshots (`docs/media/` — 15 Captures)

| Screenshot | Relative Link | What It Shows |
| :--- | :--- | :--- |
| Beat 3 THE ERASER Clash | [`../docs/media/intro-boss-clash.png`](../docs/media/intro-boss-clash.png) | `1280×720` — 60 FPS 4-Beat Intro climax: 9-Color Prism Beam vs Ultra-HD THE ERASER |
| Bleached / Restored Wave | [`../docs/media/combat-color-wave.png`](../docs/media/combat-color-wave.png) | `1280×720` — Real-time world color restoration & v4.7.2 level-scaled resource bar (`TL · 165/165`) |
| 4P Co-op Boss Raid | [`../docs/media/coop-boss-raid.png`](../docs/media/coop-boss-raid.png) | `1280×720` — 4-player 3-Phase Boss fight, Team Resonance & clean drops |
| 6 Co-op Puzzles | [`../docs/media/coop-puzzles.png`](../docs/media/coop-puzzles.png) | `1280×720` — Glowing Elemental Pads / Laser Obby / XOR Runes |
| Living Community Town | [`../docs/media/community-town.png`](../docs/media/community-town.png) | `1280×720` — 13-NPC PA1 Town Square, Free Town Sprint, Nameplates, Ribbons, `[PRISM]` Guild & Chat |
| Calling Card Studio `[C]` | [`../docs/media/calling-card-studio.png`](../docs/media/calling-card-studio.png) | `1280×720` — 4-tab studio, 16 avatars & 20 Achievements |
| Mobile Twin-Stick PWA | [`../docs/media/mobile-twin-stick.png`](../docs/media/mobile-twin-stick.png) | `844×390` — Zero-drain walk, explicit `CHẠY` + `AUTO` pills, drag-to-aim `[E]` & `0px²` HUD overlap |
| Ultra-HD 4-Slot Inventory `[I]` | [`../docs/media/inventory.png`](../docs/media/inventory.png) | `1280×720` — 4 Equipment Slots (`Weapon/Helmet/Armor/Accessory`), Ultra-HD Paper-Doll & `(4/4)` Set |
| Character Creation `[Q]` Preview | [`../docs/media/character-create.png`](../docs/media/character-create.png) | `1280×720` — Transparent `[Q]` skill preview with zero light halo over starry Aethel temple |
| World Map `[M]` | [`../docs/media/world-map.png`](../docs/media/world-map.png) | `1280×720` — 10-Map progression, 8 Sealed Portals & Fast Travel |

---

## Press & Creator Contact
- **Play & Test Live:** [`https://pixtel.pages.dev/`](https://pixtel.pages.dev/)
- **Source & Issues:** [`https://github.com/TrungLegit/PixTel`](https://github.com/TrungLegit/PixTel)
- **Usage Rights:** Creators, journalists, streamers, and portals may freely capture, remix, clip, and embed all assets in `docs/media/` and `marketing/` with attribution to **PIXTEL (`https://pixtel.pages.dev/`)**.
