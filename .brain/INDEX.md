# Project Brain Index
*Generated: 2026-12-04T15:56:09.806335+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (262 files)
- **public/** (43 files)
- **.agents/** (38 files)
- **docs/** (32 files)
- **tests/** (29 files)

## Central Nodes
- `file:src/game.ts` (file, 130 links): Core game engine uniting Wave 4 27-species SkeletonRigs, PA 1 art, BUG 01-16, 10-map portals, Dungeon Sanctum, and 10 regional NPCs.
- `file:tests/featureTests.ts` (file, 92 links): Master 125-suite verification runner combining main Wave 4/Auth/Admin/BUG01-16 suites and Phase 3/4/6/7 + Redesign suites.
- `file:DEV_LOG.md` (file, 46 links): Chronological team dev log combining Wave 4 UI/Rigs, Cloud Auth/Admin, and Redesign 10-Map/Portal/NPC + Phase 3/4/6/7 stack.
- `file:server/coopServer.ts` (file, 42 links): Unified HTTP + WS v3 server hosting Cloud Auth/Chat, Super Admin OAuth, dual /api/mail* & /api/mailbox*, Loot Pity, Trade, Guilds & LiveOps.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/data/maps.ts` (file, 27 links): Unified 10-map catalog combining Starter Outskirts, 8 progressive portals, Dungeon Sanctum, 4 Expansion Boss IDs & bossArenas.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `file:src/ui/DialogueModal.ts` (file, 20 links): Unified dialogue & shop UI combining Wave 4 PA 1 portraits, Admin price overrides, quest stash overflow, and 10 regional NPC panels.
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source

## Recent Decisions
- **Unified Merge: 10-Map Portal/Dungeon/NPC Redesign + Phase 3/4/6/7 with Wave 4 UI & Cloud Auth on main** (`decision:20261204155608-unified-merge-10map-portaldungeonnpc`): Merged db12afc into main (ea4c28c) via 4 Swarm workers preserving 10 maps, 8 escalating portal seals, Dungeon Sanctum stat gate, 10 specialist NPCs, Be Vietnam Pro typography, Phase 3/4/6/7 LiveOps/Trade/Guild/Wiki, Wave 4 16-bit UI/27 rigs, Cloud Auth/Chat, and Super Admin OAuth
- **Replace open 4-corner town shortcuts with 10-map sealed progression, Spawn Dungeon stat gate, Anti-Snowball, and 10 regional NPCs** (`decision:20261204125956-replace-open-4corner-town`): Enclosed starter town + outskirts (Lv1-2), 8 escalating PORTAL_UNLOCK_RULES, repeatable town_to_dungeon stat+level gate (Lv>=10, ATK+MAG>=75, DEF>=35, MaxHP>=480), Boss 1-3 tier attenuation + Soft Level-Tier Gear Sync + 18% boss hit cap, and 10 functional regional NPCs.
- **Redesign Steps 2-3 Proposal (Awaiting Step 4 Approval)** (`decision:20261204113659-redesign-steps-23-proposal`): Authored DESIGN_RESEARCH.md and GAME_DESIGN.md presenting Lean (A), Balanced Live-RPG (B recommended), and Full Expansion (C) options without modifying gameplay code
- **Redesign Step 1 Typography Pairing (Be Vietnam Pro + Pixelify Sans)** (`decision:20261204113106-redesign-step-1-typography`): Separated Be Vietnam Pro (SIL OFL) for readable Vietnamese UI/prose/Wiki from Pixelify Sans/PixTel Digits for numeric counters and badges, with even >=12px sizes and user font scale presets
- **Phase 6 Wiki Completion (8/8)** (`decision:20261204111328-phase-6-wiki-completion`): Completed Phase 6 multi-entry /wiki SPA, auto-catalog, 6 guides, unauthenticated live endpoints without PII leak, SEO sitemap, and full E2E verification

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.env.example` (.env.example)
- `file:.github/workflows/deploy-pages.yml` (.github/workflows/deploy-pages.yml)
- `file:README.md` (README.md)
- `file:docs/BALANCE.md` (docs/BALANCE.md)
- `file:docs/CREDITS.md` (docs/CREDITS.md)
- `file:docs/DEPLOYMENT.md` (docs/DEPLOYMENT.md)
- `file:index.html` (index.html)
- `file:package.json` (package.json)
- `file:preview for devs/README.md` (preview for devs/README.md)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
- `file:render.yaml` (render.yaml)
- `file:server/mailboxService.ts` (server/mailboxService.ts)
- `file:server/playerDataRepository.ts` (server/playerDataRepository.ts)
- `file:src/assets/codixel-enemies.json` (src/assets/codixel-enemies.json)
- `file:src/assets/codixel-enemies.png` (src/assets/codixel-enemies.png)
- `file:src/audio/chiptuneSynth.ts` (src/audio/chiptuneSynth.ts)
- `file:src/config/api.ts` (src/config/api.ts)
- `file:src/data/enemies.ts` (src/data/enemies.ts)
- `file:src/data/tutorialSteps.ts` (src/data/tutorialSteps.ts)
- `file:src/data/worldConfig.ts` (src/data/worldConfig.ts)
- `file:src/graphics/enemyAtlas.ts` (src/graphics/enemyAtlas.ts)
- `file:src/graphics/heroSprites.ts` (src/graphics/heroSprites.ts)
- `file:src/graphics/pixelSprites.ts` (src/graphics/pixelSprites.ts)
- `file:src/graphics/worldSprites.ts` (src/graphics/worldSprites.ts)
- `file:src/main.ts` (src/main.ts)
- `file:src/net/accountClient.ts` (src/net/accountClient.ts)
- `file:src/net/cloudSaveClient.ts` (src/net/cloudSaveClient.ts)
- `file:src/net/gameGatewayClient.ts` (src/net/gameGatewayClient.ts)
- `file:src/net/mailboxClient.ts` (src/net/mailboxClient.ts)
- `file:src/net/protocol.ts` (src/net/protocol.ts)
- `file:src/systems/combat.ts` (src/systems/combat.ts)
- `file:src/systems/saveSystem.ts` (src/systems/saveSystem.ts)
- `file:src/ui/ChatPanel.ts` (src/ui/ChatPanel.ts)
- `file:src/ui/ClassSelect.ts` (src/ui/ClassSelect.ts)
- `file:src/ui/CutsceneModal.ts` (src/ui/CutsceneModal.ts)
- `file:src/ui/HUD.ts` (src/ui/HUD.ts)
- `file:src/ui/HomeScreen.ts` (src/ui/HomeScreen.ts)
- `file:src/ui/InventoryModal.ts` (src/ui/InventoryModal.ts)
- `file:src/ui/ItemReviewTooltip.ts` (src/ui/ItemReviewTooltip.ts)
- `file:src/ui/MobileTouchUI.ts` (src/ui/MobileTouchUI.ts)
- `file:src/ui/QuestJournalModal.ts` (src/ui/QuestJournalModal.ts)
- `file:src/vfx/pixelfx/core/font.js` (src/vfx/pixelfx/core/font.js)
- `file:src/vfx/vfxManager.ts` (src/vfx/vfxManager.ts)
- `file:src/world/entities.ts` (src/world/entities.ts)
- `file:src/world/interactables.ts` (src/world/interactables.ts)
- `file:src/world/spawner.ts` (src/world/spawner.ts)
- `file:style.css` (style.css)
- `file:supabase/config.toml` (supabase/config.toml)
- `file:supabase/tests/rls.test.sql` (supabase/tests/rls.test.sql)
- `file:tests/phase4ExportTests.ts` (tests/phase4ExportTests.ts)
- `file:tests/phase4LootServerTests.ts` (tests/phase4LootServerTests.ts)
- `file:tests/phase4Tests.ts` (tests/phase4Tests.ts)
