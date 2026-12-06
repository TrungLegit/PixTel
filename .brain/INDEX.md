# Project Brain Index
*Generated: 2026-12-06T08:36:47.734468+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (296 files)
- **public/** (47 files)
- **.agents/** (38 files)
- **tests/** (35 files)
- **docs/** (33 files)

## Central Nodes
- `file:tests/featureTests.ts` (file, 97 links): Registered both Suite 43 Crash Resilience and Suite 44 Dynamic [Space] Dash & [E] Skill VFX tests (132/132 suites).
- `file:DEV_LOG.md` (file, 57 links): Merged v4.3.2 cloud parity/auto-sync and v4.2.3 dash/skill VFX entries preserving full changelog history.
- `file:src/main.ts` (file, 46 links): Wired SupabaseCloudAuthApi, HttpCloudSaveProvider, MailboxClient, social clients, loot sync, and Cloud Gateway chat across login, shard switches, and game start.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/data/enemies.ts` (file, 29 links): Rebalanced mid/late mobs, mini-bosses, and 8 bosses HP/ATK/DEF/BleachShield while keeping null_slime Lv1 fair.
- `file:src/audio/chiptuneSynth.ts` (file, 25 links): Hardened _playBuffer, tone, and noise with finite parameter clamps and try/catch around WebAudio calls, and guarded DOM addEventListener checks in _bindMobileAutoUnlock().
- `decision:20261205080004-onboarding-16bit-architecture` (decision, 24 links): Implemented Onboarding behind ONBOARDING_ENABLED flag (?onboarding=0 fallback), with shared validators decoupled from src/data chunks (nameBank & servers free of cross-chunk runtime imports), scrypt/PBKDF2 dual Local/Remote AuthApi, Save V2->V3 character locking + corrupt backup 
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `file:README.md` (file, 21 links): Updated project documentation with Onboarding screenshots, controls, and VITE_SERVER_URL / VITE_ONBOARDING_ENABLED.

## Recent Decisions
- **PIXTEL v4.3.2 GitHub to Cloudflare Pages Auto-Sync and Supabase Cloud Shards** (`decision:20261206083226-pixtel-v432-github-to`): Synced 17 Supabase migrations, deployed pixtel-api v5 with unified mailbox/LiveOps/public endpoints, wired SupabaseCloudAuthApi for aethel-1..5 shards, restored GitHub Actions deploy-pages/keepalive/server/backup workflows, and added public/_worker.js auto-syncing pixtel.pages.de
- **PIXTEL v4.3.0 Adaptive PC/Mobile UI & HD Verification** (`decision:20261205161728-pixtel-v430-adaptive-pcmobile`): Completed 79-PNG carved-bronze UI overhaul across 7 screens and 4 viewports with zero gameplay/data/net/test changes; added Node-DOM guards in InventoryModal/ItemReviewTooltip so 130/130 tests pass.
- **UI Overhaul Matching 7 Carved-Bronze Reference Mockups** (`decision:20261205124306-ui-overhaul-matching-7`): Restyled all 7 UI screens (ClassSelect, HUD, Inventory/Tooltip, Quest/Dialogue, WorldMap, Login, Loading) in carved-bronze 16-bit aesthetic matching docs/ui-reference/ with zero logic/data/test edits.
- **PIXTEL v4.2.1 Onboarding Integration Hardening and Live Pages Cutover** (`decision:20261205081236-pixtel-v421-onboarding-integration`): Completed 16-bit Onboarding integration (LoginScene, AuthModal, 3-region Character Creation, RenameModal, Save V3 migration, SaveSystemOptions injection, cross-server session & loopback URL guards) and deployed live to https://pixtel.pages.dev/.
- **Onboarding 16-bit Architecture & Cross-Chunk Boundary** (`decision:20261205080004-onboarding-16bit-architecture`): Implemented Onboarding behind ONBOARDING_ENABLED flag (?onboarding=0 fallback), with shared validators decoupled from src/data chunks (nameBank & servers free of cross-chunk runtime imports), scrypt/PBKDF2 dual Local/Remote AuthApi, Save V2->V3 character locking + corrupt backup 

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
- `file:src/game.ts` (src/game.ts)
- `file:src/graphics/createScene.ts` (src/graphics/createScene.ts)
- `file:src/graphics/paperDoll.ts` (src/graphics/paperDoll.ts)
- `file:src/graphics/pixelfxHeroModels.ts` (src/graphics/pixelfxHeroModels.ts)
- `file:src/systems/combat.ts` (src/systems/combat.ts)
- `file:src/vfx/pixelfx/fx/pixtel/compile-turret.js` (src/vfx/pixelfx/fx/pixtel/compile-turret.js)
- `file:src/vfx/pixelfx/fx/pixtel/frame-skip.js` (src/vfx/pixelfx/fx/pixtel/frame-skip.js)
- `file:src/vfx/pixelfx/fx/pixtel/prism-beam.js` (src/vfx/pixelfx/fx/pixtel/prism-beam.js)
- `file:src/vfx/vfxManager.ts` (src/vfx/vfxManager.ts)
- `file:index.html` (index.html)
- `file:public/sitemap.xml` (public/sitemap.xml)
- `file:server/coopServer.ts` (server/coopServer.ts)
- `file:src/graphics/loginScene.ts` (src/graphics/loginScene.ts)
- `file:src/systems/cameraSettings.ts` (src/systems/cameraSettings.ts)
- `file:src/ui/HUD.ts` (src/ui/HUD.ts)
- `file:src/ui/LoginScreen.ts` (src/ui/LoginScreen.ts)
- `file:src/ui/MobileTouchUI.ts` (src/ui/MobileTouchUI.ts)
- `file:src/ui/hudPreGameRedesign.css` (src/ui/hudPreGameRedesign.css)
- `file:src/vfx/fxAtlas.ts` (src/vfx/fxAtlas.ts)
- `file:src/vfx/pixelfx/core/fx.js` (src/vfx/pixelfx/core/fx.js)
- `file:src/vfx/pixelfx/core/index.js` (src/vfx/pixelfx/core/index.js)
- `file:src/vfx/pixelfx/core/painter.js` (src/vfx/pixelfx/core/painter.js)
- `file:src/vfx/pixelfxTypes.ts` (src/vfx/pixelfxTypes.ts)
- `file:style.css` (style.css)
- `file:src/ui/ClassSelect.ts` (src/ui/ClassSelect.ts)
- `file:src/ui/DialogueModal.ts` (src/ui/DialogueModal.ts)
- `file:src/ui/InventoryModal.ts` (src/ui/InventoryModal.ts)
- `file:src/ui/ItemReviewTooltip.ts` (src/ui/ItemReviewTooltip.ts)
- `file:src/ui/LoadingScreen.ts` (src/ui/LoadingScreen.ts)
- `file:src/ui/QuestJournalModal.ts` (src/ui/QuestJournalModal.ts)
- `file:src/ui/WorldMapModal.ts` (src/ui/WorldMapModal.ts)
- `file:src/ui/modalsRedesign.css` (src/ui/modalsRedesign.css)
- `file:src/ui/pixelUiKit.css` (src/ui/pixelUiKit.css)
- `file:tools/extract_ui_assets.py` (tools/extract_ui_assets.py)
- `file:tools/extracted_palette.json` (tools/extracted_palette.json)
- `file:tools/round1_baseline.json` (tools/round1_baseline.json)
- `file:docs/wiki-guides/class-builds.md` (docs/wiki-guides/class-builds.md)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
- `file:server/authServer.ts` (server/authServer.ts)
- `file:server/inMemoryRepository.ts` (server/inMemoryRepository.ts)
- `file:server/playerDataRepository.ts` (server/playerDataRepository.ts)
- `file:src/assets/codixel-icons.json` (src/assets/codixel-icons.json)
- `file:src/assets/codixel-icons.png` (src/assets/codixel-icons.png)
- `file:src/data/attendanceRewards.ts` (src/data/attendanceRewards.ts)
- `file:src/data/classes.ts` (src/data/classes.ts)
- `file:src/data/equipments.ts` (src/data/equipments.ts)
