# Project Brain Index
*Generated: 2026-12-05T02:37:50.917468+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (263 files)
- **public/** (43 files)
- **.agents/** (38 files)
- **docs/** (32 files)
- **tests/** (30 files)

## Central Nodes
- `file:src/game.ts` (file, 131 links): Dynamic cameraZoom/viewW/viewH, resize debouncing, screenToWorld/worldToScreen, and dynamic viewport culling/clamping.
- `file:tests/featureTests.ts` (file, 93 links): Added Suite 38 covering Auto-Resolution profiles, DPI scaling, FOV clamps, and screenToWorld/worldToScreen round-trip.
- `file:src/vfx/vfxManager.ts` (file, 93 links): Mutable viewport w/h with resize() for dynamic camera FOV.
- `file:src/systems/combat.ts` (file, 59 links): Implemented Co-op multi-player scaling and Guest threat attacks, Phase 2/3 & Lv>=12 armor, tiered Boss single-hit cap, Knight/Mage AoE burst smoothing, and fixed _linePierceHit/_meleeArcHit splice iteration.
- `file:DEV_LOG.md` (file, 48 links): Logged Difficulty Overhaul & Co-op scaling on feat/difficulty-overhaul.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `file:src/main.ts` (file, 40 links): Pause Modal camera zoom controls with live preview, preset buttons, slider, and reset-to-auto.
- `file:src/ui/HUD.ts` (file, 40 links): Draws live cyan camera FOV outline rectangle on the minimap matching active viewW/viewH.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/data/enemies.ts` (file, 29 links): Rebalanced mid/late mobs, mini-bosses, and 8 bosses HP/ATK/DEF/BleachShield while keeping null_slime Lv1 fair.

## Recent Decisions
- **Difficulty Overhaul, 4-Class Burst Smoothing & 4P Co-op Scaling** (`decision:20261205023617-difficulty-overhaul-4class-burst`): Boosted mid/late mob and boss stats/cadence, added Host-authoritative Co-op scaling (3.70x HP / 1.60x ATK in 4P) plus Guest local threat attacks, tiered Boss single-hit caps, and smoothed Knight/Mage AoE while preserving Lv1 town fairness.
- **Port Camera Zoom & Auto-Resolution cleanly onto origin/main** (`decision:20261205015832-port-camera-zoom`): Branched feat/camera-zoom-auto-res from origin/main (110ddc7) and ported only Camera Zoom, Auto-Resolution profiles, Pause Live Preview UI, minimap FOV box, and Suite 38 tests with zero multiplayer/combat/server edits.
- **Unified Merge: 10-Map Portal/Dungeon/NPC Redesign + Phase 3/4/6/7 with Wave 4 UI & Cloud Auth on main** (`decision:20261204155608-unified-merge-10map-portaldungeonnpc`): Merged db12afc into main (ea4c28c) via 4 Swarm workers preserving 10 maps, 8 escalating portal seals, Dungeon Sanctum stat gate, 10 specialist NPCs, Be Vietnam Pro typography, Phase 3/4/6/7 LiveOps/Trade/Guild/Wiki, Wave 4 16-bit UI/27 rigs, Cloud Auth/Chat, and Super Admin OAuth
- **Replace open 4-corner town shortcuts with 10-map sealed progression, Spawn Dungeon stat gate, Anti-Snowball, and 10 regional NPCs** (`decision:20261204125956-replace-open-4corner-town`): Enclosed starter town + outskirts (Lv1-2), 8 escalating PORTAL_UNLOCK_RULES, repeatable town_to_dungeon stat+level gate (Lv>=10, ATK+MAG>=75, DEF>=35, MaxHP>=480), Boss 1-3 tier attenuation + Soft Level-Tier Gear Sync + 18% boss hit cap, and 10 functional regional NPCs.
- **Redesign Steps 2-3 Proposal (Awaiting Step 4 Approval)** (`decision:20261204113659-redesign-steps-23-proposal`): Authored DESIGN_RESEARCH.md and GAME_DESIGN.md presenting Lean (A), Balanced Live-RPG (B recommended), and Full Expansion (C) options without modifying gameplay code

## Stale Files (Need Re-reading)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
- `file:package-lock.json` (package-lock.json)
- `file:public/robots.txt` (public/robots.txt)
- `file:public/sitemap.xml` (public/sitemap.xml)
- `file:.env.example` (.env.example)
- `file:README.md` (README.md)
- `file:admin.html` (admin.html)
- `file:docs/ART_STYLE.md` (docs/ART_STYLE.md)
- `file:docs/CREDITS.md` (docs/CREDITS.md)
- `file:docs/DEPLOYMENT.md` (docs/DEPLOYMENT.md)
- `file:docs/ITEM_VISUAL_REPORT.md` (docs/ITEM_VISUAL_REPORT.md)
- `file:docs/MAILBOX_AND_ADMIN.md` (docs/MAILBOX_AND_ADMIN.md)
- `file:docs/QA_PERFORMANCE_SECURITY_REPORT.md` (docs/QA_PERFORMANCE_SECURITY_REPORT.md)
- `file:preview for devs/2026-11-26-v3.1-core16-items-inventory-ui-preview.md` (preview for devs/2026-11-26-v3.1-core16-items-inventory-ui-preview.md)
- `file:preview for devs/2026-11-26-v3.1.1-pixelfx-hd-graphics-overhaul.md` (preview for devs/2026-11-26-v3.1.1-pixelfx-hd-graphics-overhaul.md)
- `file:preview for devs/2026-12-04-ui-hud-overhaul-and-wave4-mobs-bosses-preview.md` (preview for devs/2026-12-04-ui-hud-overhaul-and-wave4-mobs-bosses-preview.md)
- `file:preview for devs/README.md` (preview for devs/README.md)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:render.yaml` (render.yaml)
- `file:scripts/build_rigged_enemies.ts` (scripts/build_rigged_enemies.ts)
- `file:scripts/extract_core16_sprites.py` (scripts/extract_core16_sprites.py)
- `file:server/adminService.ts` (server/adminService.ts)
- `file:server/coopServer.ts` (server/coopServer.ts)
- `file:server/inMemoryRepository.ts` (server/inMemoryRepository.ts)
- `file:server/mailboxService.ts` (server/mailboxService.ts)
- `file:server/playerDataRepository.ts` (server/playerDataRepository.ts)
- `file:server/superAdminAuth.ts` (server/superAdminAuth.ts)
- `file:src/admin/admin.css` (src/admin/admin.css)
- `file:src/admin/adminClient.ts` (src/admin/adminClient.ts)
- `file:src/admin/main.ts` (src/admin/main.ts)
- `file:src/assets/codixel-enemies.json` (src/assets/codixel-enemies.json)
- `file:src/assets/codixel-paperdoll.json` (src/assets/codixel-paperdoll.json)
- `file:src/audio/bgmSequencer.ts` (src/audio/bgmSequencer.ts)
- `file:src/config/api.ts` (src/config/api.ts)
- `file:src/data/lootTables.ts` (src/data/lootTables.ts)
- `file:src/data/maps.ts` (src/data/maps.ts)
- `file:src/data/sets.ts` (src/data/sets.ts)
- `file:src/data/tutorialSteps.ts` (src/data/tutorialSteps.ts)
- `file:src/graphics/bossRigDefs.ts` (src/graphics/bossRigDefs.ts)
- `file:src/graphics/chestModels.ts` (src/graphics/chestModels.ts)
- `file:src/graphics/enemyAtlas.ts` (src/graphics/enemyAtlas.ts)
- `file:src/graphics/envInteractableModels.ts` (src/graphics/envInteractableModels.ts)
- `file:src/graphics/heroSprites.ts` (src/graphics/heroSprites.ts)
- `file:src/graphics/interactHighlight.ts` (src/graphics/interactHighlight.ts)
- `file:src/graphics/mobRigDefs.ts` (src/graphics/mobRigDefs.ts)
- `file:src/graphics/npcModels.ts` (src/graphics/npcModels.ts)
- `file:src/graphics/pillarModels.ts` (src/graphics/pillarModels.ts)
- `file:src/graphics/pixelSprites.ts` (src/graphics/pixelSprites.ts)
- `file:src/graphics/portalModels.ts` (src/graphics/portalModels.ts)
- `file:src/graphics/skeletalRig.ts` (src/graphics/skeletalRig.ts)
- `file:src/graphics/worldSprites.ts` (src/graphics/worldSprites.ts)
- `file:src/net/accountClient.ts` (src/net/accountClient.ts)
