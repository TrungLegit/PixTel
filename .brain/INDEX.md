# Project Brain Index
*Generated: 2026-12-05T05:59:36.110530+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (262 files)
- **public/** (43 files)
- **.agents/** (38 files)
- **docs/** (32 files)
- **tests/** (30 files)

## Central Nodes
- `file:src/game.ts` (file, 133 links): Fixed Guest hit_enemy level overwrite via RemoteAttackerOverride, damage_ack, projectile/hazard sync, _isSameWorldInstance gate, portal anti-bypass, Host migration state, and summon rendering.
- `file:tests/featureTests.ts` (file, 93 links): Updated Backpack Tier 1 380G assertion and wired runCoopBalancePatchTests as Suite 126.
- `file:src/systems/combat.ts` (file, 55 links): Added RemoteAttackerOverride isolation, 1.2s aggro lock hysteresis, Co-op XP/gold scaling, afterimage 1.85x tuning, and enemy direct strike sync.
- `file:DEV_LOG.md` (file, 47 links): Recorded v4.0.1 4-player Co-op stress-test balance patch and 9 multiplayer sync fixes.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/systems/inventorySystem.ts` (file, 29 links): Raised Backpack Tier 1 upgrade price from 250G to 380G for smoother early-game progression.
- `file:src/world/entities.ts` (file, 27 links): Added aggroTargetId and aggroLockTimer fields on EnemyEntity for Co-op target hysteresis.
- `file:src/ui/HomeScreen.ts` (file, 25 links): Allowed Guest players to open the public shard server panel read-only with Co-op [P] guidance.
- `file:src/net/protocol.ts` (file, 23 links): Extended PlayerNetSnapshot, EnemyNetSnapshot, and world_state for summons, projectiles, hazards, and added damage_ack and enemy_direct_strike.

## Recent Decisions
- **PIXTEL v4.0.1 Co-op 4-Player Balance Patch & 9 Sync Fixes** (`decision:20261205055917-pixtel-v401-coop-4player`): Applied class/economy tuning (Bit Rogue nerf, Pixel Tinker buff, 4p enemy HP/shield/ATK scaling, 0.7x XP & 0.8x normal mob gold, Mira 160G/380G) and resolved 9 multiplayer sync bugs across CoopClient, protocol, CombatSystem, WorldSpawner, HomeScreen, and Game.
- **Unified Merge: 10-Map Portal/Dungeon/NPC Redesign + Phase 3/4/6/7 with Wave 4 UI & Cloud Auth on main** (`decision:20261204155608-unified-merge-10map-portaldungeonnpc`): Merged db12afc into main (ea4c28c) via 4 Swarm workers preserving 10 maps, 8 escalating portal seals, Dungeon Sanctum stat gate, 10 specialist NPCs, Be Vietnam Pro typography, Phase 3/4/6/7 LiveOps/Trade/Guild/Wiki, Wave 4 16-bit UI/27 rigs, Cloud Auth/Chat, and Super Admin OAuth
- **Replace open 4-corner town shortcuts with 10-map sealed progression, Spawn Dungeon stat gate, Anti-Snowball, and 10 regional NPCs** (`decision:20261204125956-replace-open-4corner-town`): Enclosed starter town + outskirts (Lv1-2), 8 escalating PORTAL_UNLOCK_RULES, repeatable town_to_dungeon stat+level gate (Lv>=10, ATK+MAG>=75, DEF>=35, MaxHP>=480), Boss 1-3 tier attenuation + Soft Level-Tier Gear Sync + 18% boss hit cap, and 10 functional regional NPCs.
- **Redesign Steps 2-3 Proposal (Awaiting Step 4 Approval)** (`decision:20261204113659-redesign-steps-23-proposal`): Authored DESIGN_RESEARCH.md and GAME_DESIGN.md presenting Lean (A), Balanced Live-RPG (B recommended), and Full Expansion (C) options without modifying gameplay code
- **Redesign Step 1 Typography Pairing (Be Vietnam Pro + Pixelify Sans)** (`decision:20261204113106-redesign-step-1-typography`): Separated Be Vietnam Pro (SIL OFL) for readable Vietnamese UI/prose/Wiki from Pixelify Sans/PixTel Digits for numeric counters and badges, with even >=12px sizes and user font scale presets

## Stale Files (Need Re-reading)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.env.example` (.env.example)
- `file:README.md` (README.md)
- `file:admin.html` (admin.html)
- `file:docs/ART_STYLE.md` (docs/ART_STYLE.md)
- `file:docs/CREDITS.md` (docs/CREDITS.md)
- `file:docs/DEPLOYMENT.md` (docs/DEPLOYMENT.md)
- `file:docs/MAILBOX_AND_ADMIN.md` (docs/MAILBOX_AND_ADMIN.md)
- `file:docs/QA_PERFORMANCE_SECURITY_REPORT.md` (docs/QA_PERFORMANCE_SECURITY_REPORT.md)
- `file:index.html` (index.html)
- `file:preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md` (preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md)
- `file:preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md` (preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md)
- `file:preview for devs/2026-11-26-v3.0-new-items-preview.md` (preview for devs/2026-11-26-v3.0-new-items-preview.md)
- `file:preview for devs/README.md` (preview for devs/README.md)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:render.yaml` (render.yaml)
- `file:scripts/build_digits_font.py` (scripts/build_digits_font.py)
- `file:scripts/extract_enemy_sprites.py` (scripts/extract_enemy_sprites.py)
- `file:server/adminService.ts` (server/adminService.ts)
- `file:server/coopServer.ts` (server/coopServer.ts)
- `file:server/inMemoryRepository.ts` (server/inMemoryRepository.ts)
- `file:server/mailboxService.ts` (server/mailboxService.ts)
- `file:server/playerDataRepository.ts` (server/playerDataRepository.ts)
- `file:server/superAdminAuth.ts` (server/superAdminAuth.ts)
- `file:src/admin/admin.css` (src/admin/admin.css)
- `file:src/admin/adminClient.ts` (src/admin/adminClient.ts)
- `file:src/admin/main.ts` (src/admin/main.ts)
- `file:src/assets/codixel-paperdoll.json` (src/assets/codixel-paperdoll.json)
- `file:src/audio/bgmSequencer.ts` (src/audio/bgmSequencer.ts)
- `file:src/config/api.ts` (src/config/api.ts)
- `file:src/data/enemies.ts` (src/data/enemies.ts)
- `file:src/data/exoticItems.ts` (src/data/exoticItems.ts)
- `file:src/data/gacha.ts` (src/data/gacha.ts)
- `file:src/data/lootTables.ts` (src/data/lootTables.ts)
- `file:src/data/maps.ts` (src/data/maps.ts)
- `file:src/data/tutorialSteps.ts` (src/data/tutorialSteps.ts)
- `file:src/graphics/chestModels.ts` (src/graphics/chestModels.ts)
- `file:src/graphics/enemyAtlas.ts` (src/graphics/enemyAtlas.ts)
- `file:src/graphics/envInteractableModels.ts` (src/graphics/envInteractableModels.ts)
- `file:src/graphics/heroSprites.ts` (src/graphics/heroSprites.ts)
- `file:src/graphics/interactHighlight.ts` (src/graphics/interactHighlight.ts)
- `file:src/graphics/npcModels.ts` (src/graphics/npcModels.ts)
- `file:src/graphics/pillarModels.ts` (src/graphics/pillarModels.ts)
- `file:src/graphics/pixelCraft.ts` (src/graphics/pixelCraft.ts)
- `file:src/graphics/pixelSprites.ts` (src/graphics/pixelSprites.ts)
- `file:src/graphics/portalModels.ts` (src/graphics/portalModels.ts)
- `file:src/graphics/tileRenderer.ts` (src/graphics/tileRenderer.ts)
- `file:src/graphics/worldSprites.ts` (src/graphics/worldSprites.ts)
- `file:src/main.ts` (src/main.ts)
- `file:src/net/accountClient.ts` (src/net/accountClient.ts)
- `file:src/net/cloudSaveClient.ts` (src/net/cloudSaveClient.ts)
- `file:src/net/gameGatewayClient.ts` (src/net/gameGatewayClient.ts)
