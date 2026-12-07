# PIXTEL v4.4.4 — Campaign Playbook & GTM Strategy

> **Authentic Media Rule:** **100% Real In-Game Footage · Zero AI Art/Video · Pure TypeScript + Canvas 2D.**  
> Every trailer, 9:16 Short, GIF, thumbnail, banner, and screenshot in this campaign is captured directly from live **PIXTEL v4.4.4** gameplay (`480×270` integer-scaled Canvas 2D, `pixelfx` procedural 3D-rigged actors, `codixel` `24×24` icons & `SkeletonRig` monsters/bosses) paired with audio synthesized directly from PIXTEL's real Web Audio API `BGM_TRACKS` and CC0 `public/sfx/*.ogg`.

---

## 1. Anti-Cliché Positioning

### The Core Hook
**"Zero AI slop. Zero 5 GB patch. Zero stamina wheel. One browser link drops 2–4 friends straight into a 16-bit Co-op Action RPG."**

Modern indie and browser game marketing is flooded with fake AI-rendered trailers, bloated WebGL binaries that stall on mobile 4G, and single-player towns pretending to be multiplayer. PIXTEL v4.4.4 wins by showing **exactly what happens the second you open [`https://pixtel.pages.dev/`](https://pixtel.pages.dev/)**:

| What Players Are Tired Of | What PIXTEL v4.4.4 Actually Ships | Verified Source Proof |
| :--- | :--- | :--- |
| Pre-rendered AI trailers that look nothing like gameplay | Live `480×270` integer-scaled Canvas 2D (`imageSmoothingEnabled = false`) rendered at 1.0x real-time | [Gameplay Demo MP4](../docs/media/gameplay-demo.mp4) |
| "Play with friends!" requiring port forwarding or 4 GB installs | **Hybrid Co-op 2–4P** (`PeerJS` WebRTC P2P + `Supabase Realtime Cloud Relay` over 4G/CG-NAT + optional Dedicated WS) with 1-tap `?room=CODE` invite URLs | [`CoopClient`](../src/net/coopClient.ts) |
| Co-op limited to hitting one HP-sponge boss together | **6 Party-Scaled Co-op Puzzles & Activities (`1..4P`)**: `elemental_pads`, XOR `logic_circuit`, `pattern_puzzle` 3×3, `obby_gauntlet`, `hold_base`, and `capture_flag` (`[F]`) | [`CoopActivitySystem`](../src/systems/coopActivities.ts) |
| Punishing stamina wheels that stop you from dodging | **Cooldown-based Dash (`[Space]`) with zero stamina drain** + LoL-style directional/zone `[E]` skillshots across **5 Classes** (incl. **Chroma Ranger** with 8 Bow/Crossbow branches & `[R]` reload) | [`CLASSES`](../src/data/classes.ts) |
| Cluttered off-class junk explosions after every kill | **Clean Monster-Kill Loot Curation (`v4.4.4`)**: max `2/3/5` ground piles, smart off-class remap or auto-gold conversion, real item names + Gold sinks (Mira 5-min Blessings, Crafting Mats, Gacha Gold Keys) | [`curateMonsterKillDrops`](../src/data/lootTables.ts) |
| Silent lobbies with generic achievements ("Kill 1,000 Slimes") | **Living Community Hub**: Calling Card Studio `[C]` (16 avatars, `#Tagname`, 8 animated Nameplates, 9 Running Ribbons/Trails), **20 Secret/Creative Achievements** (*Khô Gà Shisa*, *Bắt Gió Giữa Trời*), Chat, 8 Emotes `[Y]`, 6 Pings `[T]`, WebRTC Voice `[Z]`, Escrow Trade, Guilds `[G]` | [`ACHIEVEMENTS`](../src/data/achievements.ts) |

### Messaging Guardrails (What We Never Say)
- **Never** use generic hype filler (*"revolutionary," "next-gen," "unleash your destiny," "epic AI-powered adventure"*).
- **Always** state **0 MB install**, **PC + Mobile PWA**, **MIT Open Source**, and **Real In-Game Footage · Zero AI Art/Video**.
- **Never** cite obsolete specs — PIXTEL v4.4.4 has **5 playable classes**, **4 equipment slots** (`Weapon`, `Helmet`, `Armor`, `Accessory`) + Potions, **220 items** (incl. 26 Elemental Arsenal `Lv.4–24` with innate `+0` elements & 15 combat passives, 16 Exotics, 8 Hidden Relics), **9 elements (`28+1` reactions)**, **10 maps**, and **8 bosses**.

---

## 2. Target Personas & Messaging Angles

### Persona A — The 4-Stack Squad on Zalo / Discord (Vietnam & SEA)
- **Who they are:** University friends, office coworkers on lunch break (`12:00–13:30 UTC+7`), and late-night Discord groups (`20:30–23:30 UTC+7`) who play on mixed hardware (one on a gaming laptop, two on iPhone/Android 4G, one on a weak office PC).
- **Friction today:** Half the group can't install a 10 GB Steam co-op game or refuses to clear phone storage.
- **PIXTEL Hook:** Copy 1 link (`https://pixtel.pages.dev/?room=CODE`) into Zalo/Discord -> tap -> play together in 10 seconds. Share spare drops with **`🎁 THẢ CHO ĐỘI`** (zero-dupe host-locked parcels), revive downed friends with **`[F]`**, and roast each other's Calling Cards (`[C]`) or secret titles like *Đi Chợ Ngắm Đồ Khi Cháy Túi*.
- **Primary Channels:** Facebook Groups, Discord servers, Zalo chat invites, TikTok VI.
- **Copy Doc:** [`./platforms/facebook-zalo-discord-vn.md`](./platforms/facebook-zalo-discord-vn.md)

### Persona B — Mechanics-First Co-op & Action RPG Players
- **Who they are:** Players on `r/CoOpGaming`, `r/webgames`, `r/indiegaming`, `itch.io`, and YouTube who care about combat feel, buildcraft, and true team mechanics.
- **Friction today:** Most browser RPGs are idle auto-battlers or shallow clickers with no real skillshots or puzzle synergy.
- **PIXTEL Hook:** 5 distinct classes with LoL-style directional/zone `[E]` abilities, **Chroma Ranger** with 8 Bow/Crossbow subtypes (`[R]` reload, Quickstep, Weak-Point shots), **9 Elements with 28+1 cross-player reactions** (`Prism` refracts without consuming the primer aura), and **6 party-scaled Co-op mechanics** (`1..4P`) from XOR rune circuits to laser-relay obby gauntlets.
- **Primary Channels:** `r/CoOpGaming`, `r/webgames`, `r/PlayMyGame`, `itch.io`, YouTube.
- **Copy Docs:** [`./platforms/reddit-and-hn.md`](./platforms/reddit-and-hn.md), [`./platforms/itch-youtube-x-producthunt.md`](./platforms/itch-youtube-x-producthunt.md)

### Persona C — Pure-Web / Pixel-Art Builders & Open-Source Devs
- **Who they are:** Indie devs, pixel artists, graphics programmers, and HN/X readers who inspect architecture, art pipelines, and source code.
- **Friction today:** Fatigue from AI-slop game covers and 80 MB runtime wrappers.
- **PIXTEL Hook:** MIT-licensed TypeScript + Vite + pure `480×270` Canvas 2D (`imageSmoothingEnabled = false`), procedural 3D-rigged `pixelfx` heroes, `codixel` `24×24` item icons + 27 `SkeletonRig` 4-dir monsters/bosses, zero-bandwidth Web Audio chiptune synthesizer, and PeerJS + Supabase Cloud Relay hybrid networking.
- **Primary Channels:** `Show HN`, `r/gamedev`, `r/pixelart`, `X (Twitter)`, `Product Hunt`.
- **Copy Docs:** [`./platforms/reddit-and-hn.md`](./platforms/reddit-and-hn.md), [`./platforms/itch-youtube-x-producthunt.md`](./platforms/itch-youtube-x-producthunt.md)

### Persona D — Mobile Twin-Stick / Handheld Commuters
- **Who they are:** Android & iOS players looking for an actual action RPG that plays cleanly in landscape PWA without gacha stamina lockouts or intrusive ads.
- **Friction today:** Browser games rarely adapt HUDs for phones or support drag-to-aim skills cleanly.
- **PIXTEL Hook:** Auto-detected Mobile Twin-Stick layout, drag-to-aim `[E]` skillshots (drag top-right to cancel), `🎯 TỰ NGẮM / NGẮM TAY` toggle, compact v4.3.6 HUD, and `Add to Home Screen` PWA install.
- **Primary Channels:** TikTok, YouTube Shorts, Instagram Reels, Facebook Mobile Gaming groups.
- **Copy Doc:** [`./platforms/tiktok-reels-shorts.md`](./platforms/tiktok-reels-shorts.md)

---

## 3. Four Creative Community Stunts

### Stunt 1 — "4P Puzzle Speedrun Night" (Co-op Mechanics Showcase)
- **Concept:** Weekly/launch-weekend squad challenge where 4-player teams run `elemental_pads`, XOR `logic_circuit`, `obby_gauntlet`, and `capture_flag` (`[F]` baton pass) back-to-back in a single recorded run.
- **Why it spreads:** Laser-relay fails (`obby_gauntlet` teleports hits back to start) and miscommunication on XOR runes create hilarious, organic 15-second clips without scripted acting.
- **Mechanics Tie-In:** Showcases `CoopActivitySystem` party scaling (`N = 1..4`) and Tactical Pings `[T]` (`🧩 Cơ quan`, `📍 Tập hợp`).
- **Clip Target:** [`./videos/pixtel-short-coop-puzzles-9x16.mp4`](./videos/pixtel-short-coop-puzzles-9x16.mp4)

### Stunt 2 — "Săn Khô Gà Shisa & Dị Nhân Bí Ẩn" (Quirky Achievement & Calling Card Flex)
- **Concept:** Instead of grinding 10,000 mobs, challenge players to unlock PIXTEL's weirdest secret achievements in `src/data/achievements.ts`, pin all 3 badges on their Calling Card (`[C]`), equip a running ribbon (`Dải Lụa Cầu Vồng 7 Sắc` / `Đàn Bướm Hư Không`), and screenshot their card in Town Square:
  - *Bắt Gió Giữa Trời* (`ach_air_grabber`) — press `[F]` 7 times into thin air when nothing is nearby.
  - *Đi Chợ Ngắm Đồ Khi Cháy Túi* (`ach_broke_window_shopper`) — visit an NPC shop with under `25G`.
  - *Kiểm Định Trọng Lực Mặt Đất* (`ach_gravity_inspector`) — get downed for the first time.
  - *Chạm Trán Linh Thú Kỳ Dị* (`ach_shisa_hunter`) — encounter **Khô Gà Shisa** inside 5-room `Dungeon Sanctum` (`+45% EXP`, `+75% Gold`, `+2 bonus loot rolls`) or open a Gacha Chest `[K]`.
- **Reward Hook:** Feature winning screenshots in Discord + issue a celebratory live event Gift Code via `[N]` / Mailbox `[L]`.

### Stunt 3 — "Zalo / Discord 1-Link Squad Drop" (Zero-Friction Lunch-Break Raids)
- **Concept:** Publish ready-to-copy 1-tap `?room=CODE` drop messages tailored to Vietnamese group chats so any host can create a room (`[P]`), paste one URL, and drop spare gear (`🎁 THẢ CHO ĐỘI`) for friends who joined 5 minutes later.
- **Why it spreads:** Solves the biggest barrier in friend-group gaming — getting 3 other people into the same instance before anyone loses patience.

### Stunt 4 — "480×270 Pure Canvas Dev Story" (Open-Source Engineering Credibility)
- **Concept:** Pair a crisp visual comparison of PIXTEL's **Bleached vs. Restored** color wave (`combat-color-wave.png`) with an honest technical breakdown on `Show HN`, `r/gamedev`, and `X`:
  - Why combat cadence was decoupled from render FPS (`src/systems/attackSpeed.ts`).
  - Why the stamina wheel was deleted in `v4.3.6` in favor of cooldown Dash `[Space]`.
  - Why monster-kill drops were capped at `2/3/5` (`curateMonsterKillDrops()`) with auto-gold conversion.
  - How PeerJS WebRTC + Supabase Realtime Cloud Relay handles mobile 4G CG-NAT automatically.

---

## 4. 14-Day Launch Rollout Calendar

| Day | Channel / Surface | Primary Asset Used | Core Action & Goal |
| :---: | :--- | :--- | :--- |
| **Day 1** | **YouTube + Website / OG** | `./videos/pixtel-trailer-youtube-16x9.mp4`, `./assets/youtube-thumbnail-1280x720.png`, `../public/og-banner.png` | Publish full 16:9 trailer (`Zero AI · Real Gameplay`); verify OG card renders cleanly on Discord/Facebook/X. |
| **Day 2** | **itch.io + GameJolt + Wiki Check** | `./assets/itch-cover-630x500.png`, `../docs/media/gameplay-demo.gif` | Launch live `itch.io` browser embed / external link page with complete `v4.4.4` screenshots & `/wiki/` link. |
| **Day 3** | **Facebook VN Groups (Indie & Pixel) + Discord** | `../docs/media/coop-combat-boss.gif`, `../public/og-banner.png` | Post VN dev/player story + Discord Embed announcement; push first `?room=` community raid window (`20:30 UTC+7`). |
| **Day 4** | **TikTok + YT Shorts + IG Reels (#1)** | `./videos/pixtel-short-coop-puzzles-9x16.mp4` | Launch 9:16 Co-op Puzzles Short (Laser Obby + XOR + Elemental Pads); pin `https://pixtel.pages.dev/` + mobile PWA tip. |
| **Day 5** | **`r/webgames` + `r/PlayMyGame`** | `../docs/media/gameplay-demo.mp4`, `../docs/media/gameplay-demo.gif` | Publish zero-install browser play thread & structured playtest request; actively reply to every comment within 2 hours. |
| **Day 6** | **X (Twitter) 5-Tweet Thread** | `./videos/pixtel-trailer-youtube-16x9.mp4`, `../docs/media/coop-boss-raid.png`, `../docs/media/coop-puzzles.gif` | Drop 5-tweet technical + gameplay launch thread tagging open-web / TypeScript / pixel-art indie builders. |
| **Day 7** | **TikTok + YT Shorts + IG Reels (#2)** | `./videos/pixtel-short-community-vibe-9x16.mp4` | Launch 9:16 Living Community Short (Calling Card `[C]`, 9 Ribbons, `🎁` Shared Loot, *Khô Gà Shisa* tease). |
| **Day 8** | **`r/CoOpGaming`** | `../docs/media/coop-puzzles.gif`, `../docs/media/coop-boss-raid.png` | Host-authoritative co-op mechanics showcase (Hybrid WebRTC/Cloud Relay + 6 puzzles + 28+1 cross-player reactions). |
| **Day 9** | **Facebook Webgame/Co-op Groups + Zalo Drop** | `../docs/media/mobile-twin-stick.png`, `./assets/social-square-1080x1080.png` | Run **"4P Puzzle Speedrun Night"** & share 1-tap Zalo `?room=CODE` squad templates for weekend co-op. |
| **Day 10** | **`r/pixelart` + `r/indiegaming`** | `../docs/media/combat-color-wave.png`, `../docs/media/community-town.png` | Showcase `480×270` integer-scaled art pipeline, Bleached/Restored transition, and `SkeletonRig` bosses (zero AI art). |
| **Day 11** | **TikTok / Shorts Reply Video #1 & #2** | Live capture + `../docs/media/mobile-twin-stick.png` | Reply directly to top viewer comments ("Plays on iPhone/Android PWA?" & "4G Co-op lag test"). |
| **Day 12** | **`Show HN` + `r/gamedev`** | `../docs/media/gameplay-demo.mp4`, `../docs/media/world-map.png` | Publish engineering deep-dive on pure Canvas 2D + Web Audio chiptune + zero-dupe loot + `Show HN` MIT repo launch. |
| **Day 13** | **Product Hunt + CrazyGames/Poki Pitch** | `./assets/og-banner-1200x630.png`, `../docs/media/calling-card-studio.png` | Launch Product Hunt listing (`00:01 PT`) & send CrazyGames/Poki web-portal pitch brief with live trailer. |
| **Day 14** | **Community Recap + *Khô Gà Shisa* Event** | `../docs/media/community-town.png`, `../docs/media/inventory.png` | Celebrate top Calling Cards (`[C]`), run *Săn Khô Gà Shisa* weekend challenge, distribute Gift Code `[N]`, review UTM metrics. |

---

## 5. UTM & `?room=` Deep-Link Tracking Strategy

### Base URL Rules
- **Canonical Play URL:** `https://pixtel.pages.dev/`
- **Canonical Wiki URL:** `https://pixtel.pages.dev/wiki/`
- **Canonical Co-op Invite URL:** `https://pixtel.pages.dev/?room=CODE` (generated directly by [`CoopClient.getInviteUrl()`](../src/net/coopClient.ts))

### Standard UTM Naming Convention
Always append lowercase, hyphenated UTM parameters when posting external links (except inside casual 1-on-1 Zalo/Messenger co-op room drops where raw `https://pixtel.pages.dev/?room=CODE` looks cleaner and more trustworthy):

```text
https://pixtel.pages.dev/?utm_source=<platform>&utm_medium=<placement>&utm_campaign=v444_launch&utm_content=<asset_or_hook>
```

| Channel | Recommended Link Template |
| :--- | :--- |
| YouTube Description | `https://pixtel.pages.dev/?utm_source=youtube&utm_medium=video_desc&utm_campaign=v444_launch&utm_content=trailer_16x9` |
| TikTok Bio / Pinned | `https://pixtel.pages.dev/?utm_source=tiktok&utm_medium=bio_pin&utm_campaign=v444_launch&utm_content=short_coop_puzzles` |
| YT Shorts / IG Reels | `https://pixtel.pages.dev/?utm_source=shorts&utm_medium=pinned&utm_campaign=v444_launch&utm_content=short_community` |
| Reddit (`r/webgames`, etc.) | `https://pixtel.pages.dev/?utm_source=reddit&utm_medium=<subreddit>&utm_campaign=v444_launch&utm_content=post_body` |
| Hacker News (`Show HN`) | `https://pixtel.pages.dev/?utm_source=hackernews&utm_medium=show_hn&utm_campaign=v444_launch` |
| Facebook VN Groups | `https://pixtel.pages.dev/?utm_source=facebook&utm_medium=vn_group&utm_campaign=v444_launch&utm_content=boss_or_puzzle` |
| Discord Announcement | `https://pixtel.pages.dev/?utm_source=discord&utm_medium=announcement&utm_campaign=v444_launch` |
| itch.io / Product Hunt | `https://pixtel.pages.dev/?utm_source=itch` / `utm_source=producthunt&utm_medium=launch&utm_campaign=v444_launch` |

### Preserving `?room=CODE` Co-op Invites
- When sharing a live room code (`?room=X7K9Q2`), keep `?room=CODE` as the first parameter (`https://pixtel.pages.dev/?room=X7K9Q2`).
- In community events ("Join Host Room"), append UTM cleanly after the room code (`https://pixtel.pages.dev/?room=X7K9Q2&utm_source=discord&utm_medium=raid_night&utm_campaign=v444_launch`) — `URLSearchParams` in `CoopClient` & `game.ts` reads `room` independently without breaking UTM tracking.
- **Core Funnel Metrics to Watch Weekly:**
  1. Landing -> Active Gameplay (`Guest` or `Cloud Account` entry rate).
  2. Co-op Room Creation / `?room=` Join Rate (`[P]` conversion).
  3. Mobile Touch / PWA Install Rate vs Desktop retention.
  4. Calling Card `[C]` customization & 7-Day Attendance `[O]` Day-2/Day-7 return rate.

---

## 6. Complete Asset -> Channel Matrix

Every file below is strictly live-captured from PIXTEL v4.4.4 (or composited solely from live screenshots + PIXTEL's in-repo fonts/bronze frames — **zero AI generation**).

| Asset Path (Relative to `marketing/`) | Spec / Format | Primary Channels | Purpose & Copy Reference |
| :--- | :--- | :--- | :--- |
| [`../docs/media/gameplay-demo.mp4`](../docs/media/gameplay-demo.mp4) | `1280×720` H.264 + AAC · `51.77s` · `9.58 MB` | `r/webgames`, `Show HN`, `X`, `itch.io`, GitHub README | Full real-time gameplay showcase with chapter lower-thirds |
| [`../docs/media/gameplay-demo.gif`](../docs/media/gameplay-demo.gif) | `640×360` GIF · `16.0s` · `3.82 MB` | `README.md`, `r/indiegaming`, `itch.io`, Product Hunt | Fast auto-loop 5-act highlight reel (Combat + Puzzles + Community) |
| [`../docs/media/coop-combat-boss.gif`](../docs/media/coop-combat-boss.gif) | `640×360` GIF · `6.78s` · `2.69 MB` | `README.md`, FB VN Groups, `r/CoOpGaming`, Discord | 4P Boss raid, 9-Element Reactions, Revive `[F]`, v4.4.4 clean loot |
| [`../docs/media/coop-puzzles.gif`](../docs/media/coop-puzzles.gif) | `640×360` GIF · `11.70s` · `1.15 MB` | `README.md`, `r/CoOpGaming`, `X`, FB VN Groups | 6 Party-scaled Co-op puzzles (`elemental_pads`, XOR, Laser Obby) |
| [`../docs/media/community-hub.gif`](../docs/media/community-hub.gif) | `640×360` GIF · `8.55s` · `2.68 MB` | `README.md`, FB VN Groups, Discord, `r/indiegaming` | Living Town Square, 8 Nameplates, 9 Ribbons, Chat, Emotes, `🎁` |
| [`./videos/pixtel-trailer-youtube-16x9.mp4`](./videos/pixtel-trailer-youtube-16x9.mp4) | `1280×720` H.264 + AAC · `51.77s` · `11.24 MB` | YouTube, `X` Thread Tweet #1, CrazyGames/Poki pitch | Official v4.4.4 full promo trailer with PIXTEL BGM + CC0 SFX |
| [`./videos/pixtel-short-coop-puzzles-9x16.mp4`](./videos/pixtel-short-coop-puzzles-9x16.mp4) | `720×1280` H.264 + AAC · `13.93s` · `1.29 MB` | TikTok, YouTube Shorts, Instagram Reels, FB Reels | Vertical 9:16 Co-op Puzzles + Boss wipe/revive clutch cut |
| [`./videos/pixtel-short-community-vibe-9x16.mp4`](./videos/pixtel-short-community-vibe-9x16.mp4) | `720×1280` H.264 + AAC · `14.33s` · `2.26 MB` | TikTok, YouTube Shorts, Instagram Reels, FB Reels | Vertical 9:16 Calling Card `[C]`, Ribbons, `🎁` Share & Shisa vibe |
| [`../public/og-banner.png`](../public/og-banner.png) / [`./assets/og-banner-1200x630.png`](./assets/og-banner-1200x630.png) | `1200×630` PNG · `508 KB` | Open Graph (`index.html`, `wiki/index.html`), Discord Embed, Product Hunt, `X` | Official social preview card (`https://pixtel.pages.dev/og-banner.png`) |
| [`./assets/youtube-thumbnail-1280x720.png`](./assets/youtube-thumbnail-1280x720.png) | `1280×720` PNG · `691 KB` | YouTube Trailer, `itch.io` video poster | High-contrast 16-bit boss/squad thumbnail |
| [`./assets/itch-cover-630x500.png`](./assets/itch-cover-630x500.png) | `630×500` PNG · `264 KB` | `itch.io`, GameJolt | Official 630×500 storefront cover card |
| [`./assets/social-square-1080x1080.png`](./assets/social-square-1080x1080.png) | `1080×1080` PNG · `613 KB` | Instagram Grid, Facebook Feed, Zalo OA/Group | 2×2 real gameplay collage (`Boss + Puzzles + Community + Danh Thiếp [C] & 20 Ấn Ký`) |
| [`../docs/media/combat-color-wave.png`](../docs/media/combat-color-wave.png) | `1280×720` PNG · `262 KB` | `r/pixelart`, `PRESS_KIT.md`, `itch.io` | Bleached -> Restored color wave & combat clarity |
| [`../docs/media/coop-boss-raid.png`](../docs/media/coop-boss-raid.png) | `1280×720` PNG · `296 KB` | `r/CoOpGaming`, `X`, Product Hunt, `itch.io` | 4-player Boss encounter + reactions + clean loot drops |
| [`../docs/media/coop-puzzles.png`](../docs/media/coop-puzzles.png) | `1280×720` PNG · `266 KB` | `r/CoOpGaming`, Discord, FB VN | Co-op puzzle arena with glowing conduits & header banner |
| [`../docs/media/community-town.png`](../docs/media/community-town.png) | `1280×720` PNG · `272 KB` | FB VN, `r/pixelart`, `PRESS_KIT.md` | Town Square with animated Nameplates, `[PRISM]` Guild tags, Ribbons, Chat |
| [`../docs/media/calling-card-studio.png`](../docs/media/calling-card-studio.png) | `1280×720` PNG · `218 KB` | Product Hunt, `X`, FB VN, `itch.io` | `[C]` Calling Card Studio 60FPS preview & 20 Achievements |
| [`../docs/media/mobile-twin-stick.png`](../docs/media/mobile-twin-stick.png) | `844×390` PNG · `135 KB` | TikTok/Shorts replies, FB Mobile groups, Product Hunt | Mobile `844×390` Twin-Stick Joystick + drag-to-aim `[E]` + slim HUD |
| [`../docs/media/inventory.png`](../docs/media/inventory.png) | `1280×720` PNG · `182 KB` | `PRESS_KIT.md`, `itch.io` | 4 Equipment Slots (`Weapon/Helmet/Armor/Accessory`) + clean compact bag |
| [`../docs/media/world-map.png`](../docs/media/world-map.png) | `1280×720` PNG · `564 KB` | `r/gamedev`, `PRESS_KIT.md`, `itch.io` | 10-Map progression (`town`, 8 combat zones, `dungeon_sanctum`) & fast travel |

### Platform Copy Index
- [`./PRESS_KIT.md`](./PRESS_KIT.md) — Bilingual EN + VI Press Kit & Fact Sheet
- [`./platforms/reddit-and-hn.md`](./platforms/reddit-and-hn.md) — `r/webgames`, `r/indiegaming`, `r/CoOpGaming`, `r/pixelart`, `r/PlayMyGame`, `r/gamedev`, `Show HN`
- [`./platforms/tiktok-reels-shorts.md`](./platforms/tiktok-reels-shorts.md) — TikTok, Reels & YT Shorts `9:16` hooks, captions & comment-reply scripts
- [`./platforms/facebook-zalo-discord-vn.md`](./platforms/facebook-zalo-discord-vn.md) — Facebook VN Groups, Discord Embed JSON, Zalo/Messenger 1-tap `?room=CODE`
- [`./platforms/itch-youtube-x-producthunt.md`](./platforms/itch-youtube-x-producthunt.md) — itch.io, GameJolt, CrazyGames/Poki pitch, YouTube metadata, X thread, Product Hunt
