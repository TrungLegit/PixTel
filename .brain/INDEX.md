# Project Brain Index
*Generated: 2026-12-05T12:43:18.607942+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (288 files)
- **public/** (46 files)
- **.agents/** (38 files)
- **tests/** (34 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/vfx/vfxManager.ts` (file, 93 links): Mutable viewport w/h with resize() for dynamic camera FOV.
- `file:DEV_LOG.md` (file, 55 links): Added v4.2.2 UI presentation overhaul log entry covering all 7 carved-bronze screens and 130/130 test verification.
- `file:src/ui/HUD.ts` (file, 42 links): Implemented hero bronze bust portrait, HP/ST/XP bars, Co-op party box, collapsible minimap toolbar drawer, and 2-row hotbar.
- `file:src/main.ts` (file, 42 links): Completed v4.2.1 onboarding wiring, save scope sync, cross-server cleanup, pause linkEmail/rename counts & home modal routing.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/ui/ItemReviewTooltip.ts` (file, 30 links): Enabled floating ItemReviewTooltip on bag item hover/tap inside InventoryModal matching carved-bronze dark plaque styling.
- `file:style.css` (file, 30 links): Restyled global carved-bronze frames, Login and Loading scenes, and Inventory dark-bronze plaque rules with even px >= 12.
- `file:index.html` (file, 29 links): Overhauled UI markup for Login, Loading, ClassSelect, HUD, Inventory, Dialogue, and WorldMap matching carved-bronze mockups while preserving all DOM IDs and hotkeys.
- `file:src/data/enemies.ts` (file, 29 links): Rebalanced mid/late mobs, mini-bosses, and 8 bosses HP/ATK/DEF/BleachShield while keeping null_slime Lv1 fair.

## Recent Decisions
- **UI Overhaul Matching 7 Carved-Bronze Reference Mockups** (`decision:20261205124306-ui-overhaul-matching-7`): Restyled all 7 UI screens (ClassSelect, HUD, Inventory/Tooltip, Quest/Dialogue, WorldMap, Login, Loading) in carved-bronze 16-bit aesthetic matching docs/ui-reference/ with zero logic/data/test edits.
- **PIXTEL v4.2.1 Onboarding Integration Hardening and Live Pages Cutover** (`decision:20261205081236-pixtel-v421-onboarding-integration`): Completed 16-bit Onboarding integration (LoginScene, AuthModal, 3-region Character Creation, RenameModal, Save V3 migration, SaveSystemOptions injection, cross-server session & loopback URL guards) and deployed live to https://pixtel.pages.dev/.
- **Onboarding 16-bit Architecture & Cross-Chunk Boundary** (`decision:20261205080004-onboarding-16bit-architecture`): Implemented Onboarding behind ONBOARDING_ENABLED flag (?onboarding=0 fallback), with shared validators decoupled from src/data chunks (nameBank & servers free of cross-chunk runtime imports), scrypt/PBKDF2 dual Local/Remote AuthApi, Save V2->V3 character locking + corrupt backup 
- **PIXTEL v4.1.0 Migration off GitHub to Cloudflare Pages and GitLab CI/CD** (`decision:20261205064352-pixtel-v410-migration-off`): Migrated static hosting to https://pixtel.pages.dev/ (with pixtel.gitlab.io backup), replaced GitHub Actions with .gitlab-ci.yml + portable .forgejo/workflows/ci.yml + CLI npm run deploy, deployed pixtel-api v4 CORS, refactored Admin OAuth2 to GitLab/Forgejo, and removed .github/
- **Difficulty Overhaul, 4-Class Burst Smoothing & 4P Co-op Scaling** (`decision:20261205023617-difficulty-overhaul-4class-burst`): Boosted mid/late mob and boss stats/cadence, added Host-authoritative Co-op scaling (3.70x HP / 1.60x ATK in 4P) plus Guest local threat attacks, tiered Boss single-hit caps, and smoothed Knight/Mage AoE while preserving Lv1 town fairness.

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:docs/wiki-guides/class-builds.md` (docs/wiki-guides/class-builds.md)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
- `file:server/authServer.ts` (server/authServer.ts)
- `file:server/coopServer.ts` (server/coopServer.ts)
- `file:server/inMemoryRepository.ts` (server/inMemoryRepository.ts)
- `file:server/playerDataRepository.ts` (server/playerDataRepository.ts)
- `file:src/assets/codixel-icons.json` (src/assets/codixel-icons.json)
- `file:src/assets/codixel-icons.png` (src/assets/codixel-icons.png)
- `file:src/audio/chiptuneSynth.ts` (src/audio/chiptuneSynth.ts)
- `file:src/data/attendanceRewards.ts` (src/data/attendanceRewards.ts)
- `file:src/data/classes.ts` (src/data/classes.ts)
- `file:src/data/equipments.ts` (src/data/equipments.ts)
- `file:src/data/gacha.ts` (src/data/gacha.ts)
- `file:src/data/hiddenItems.ts` (src/data/hiddenItems.ts)
- `file:src/data/items.ts` (src/data/items.ts)
- `file:src/data/lootTables.ts` (src/data/lootTables.ts)
- `file:src/data/recipes.ts` (src/data/recipes.ts)
- `file:src/data/types.ts` (src/data/types.ts)
- `file:src/data/weaponSkills.ts` (src/data/weaponSkills.ts)
- `file:src/game.ts` (src/game.ts)
- `file:src/graphics/createScene.ts` (src/graphics/createScene.ts)
- `file:src/graphics/heroSprites.ts` (src/graphics/heroSprites.ts)
- `file:src/graphics/itemIcons.ts` (src/graphics/itemIcons.ts)
- `file:src/graphics/pixelSprites.ts` (src/graphics/pixelSprites.ts)
- `file:src/graphics/pixelfxHeroModels.ts` (src/graphics/pixelfxHeroModels.ts)
- `file:src/net/accountClient.ts` (src/net/accountClient.ts)
- `file:src/net/cloudSaveClient.ts` (src/net/cloudSaveClient.ts)
- `file:src/net/coopClient.ts` (src/net/coopClient.ts)
- `file:src/net/gameGatewayClient.ts` (src/net/gameGatewayClient.ts)
- `file:src/net/protocol.ts` (src/net/protocol.ts)
- `file:src/systems/combat.ts` (src/systems/combat.ts)
- `file:src/systems/inventorySystem.ts` (src/systems/inventorySystem.ts)
- `file:src/systems/saveSystem.ts` (src/systems/saveSystem.ts)
- `file:src/ui/ChatPanel.ts` (src/ui/ChatPanel.ts)
- `file:src/ui/CoopModal.ts` (src/ui/CoopModal.ts)
- `file:src/ui/CutsceneModal.ts` (src/ui/CutsceneModal.ts)
- `file:src/ui/HomeScreen.ts` (src/ui/HomeScreen.ts)
- `file:src/ui/MobileTouchUI.ts` (src/ui/MobileTouchUI.ts)
- `file:src/ui/TutorialModal.ts` (src/ui/TutorialModal.ts)
- `file:src/ui/tradeGuildStyles.ts` (src/ui/tradeGuildStyles.ts)
- `file:src/utils/playerName.ts` (src/utils/playerName.ts)
- `file:src/vfx/pixelfx/core/rig.js` (src/vfx/pixelfx/core/rig.js)
- `file:src/wiki/guidesData.ts` (src/wiki/guidesData.ts)
- `file:src/wiki/renderCatalogPages.ts` (src/wiki/renderCatalogPages.ts)
- `file:src/world/entities.ts` (src/world/entities.ts)
- `file:src/world/spawner.ts` (src/world/spawner.ts)
- `file:supabase/functions/pixtel-api/index.ts` (supabase/functions/pixtel-api/index.ts)
- `file:tests/coopBalancePatchTests.ts` (tests/coopBalancePatchTests.ts)
- `file:tests/featureTests.ts` (tests/featureTests.ts)
- `file:tests/phase7AttendanceTests.ts` (tests/phase7AttendanceTests.ts)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:src/audio/bgmSequencer.ts` (src/audio/bgmSequencer.ts)
- `file:src/config/api.ts` (src/config/api.ts)
- `file:.env` (.env)
- `file:.env.example` (.env.example)
- `file:src/graphics/paperDoll.ts` (src/graphics/paperDoll.ts)
