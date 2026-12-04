# Project Brain Index
*Generated: 2026-12-04T10:01:04.813765+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (221 files)
- **.agents/** (38 files)
- **public/** (38 files)
- **(root)/** (19 files)
- **scripts/** (14 files)

## Central Nodes
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/systems/saveSystem.ts` (file, 27 links): Tracks pending debounce status, flushes debounced and next-queued cloud saves sequentially, and handles session_expired errors.
- `file:src/data/maps.ts` (file, 25 links): Added per-map expansion bossIds, bossArenas metadata, and getBossArenaForMap() helper.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source
- `file:src/graphics/tileRenderer.ts` (file, 16 links): Selects map-specific procedural tile atlases for standalone WorldMap instances and overview colors.
- `decision:20261201071614-add-runtime-portals-over` (decision, 16 links): Implement level-gated portal interactions and map-scoped drop lookup using current biome regions, preserving the existing seamless WorldMap and coordinate-based saves until dedicated map-instance generation is safe.
- `file:src/net/gameGatewayClient.ts` (file, 13 links): Combines WS 4001 supersede non-loop handling, post-connect exponential backoff, and Cloud Supabase Realtime chat/presence fallback.
- `decision:20261201010033-add-additive-solo-trials` (decision, 13 links): Keep solo challenge and cosmetic progress in an optional sanitized progression save namespace; define trial and chronicle catalogs separately, use existing world interactions and statistics, and leave item/enemy schemas unchanged.
- `file:src/data/lootTables.ts` (file, 12 links): Indexed MAP_ENEMY_DROP_TABLES by MapId across all 9 maps including all expansion enemies and bosses.

## Recent Decisions
- **PIXTEL v3.9.3 Full 16-Bug Stabilization and Multi-Device QA** (`decision:20261204095436-pixtel-v393-full-16bug`): Separated 4 unique expansion boss IDs and per-map bossArenas, indexed MAP_ENEMY_DROP_TABLES by MapId, synchronized Co-op mapId Host->Guest, eliminated Mobile Forge collapse & HUD/Chat overlaps (0px overlap across PC/Mobile), added idempotent BGM auto-unlock, SaveSystem pending fl
- **Final Super Admin GitHub OAuth Whitelist** (`decision:20261204074640-final-super-admin-github`): Admin authentication uses server-side GitHub OAuth verified strictly by immutable numeric GitHub User IDs for exactly 3 Super Admins (TrungLegit=152249507, chu0n6-iot=353653686, lukhachyaros=78089650) with equal permissions, explicit username mismatch confirmation, independent SH
- **Implement server-authoritative Mailbox, RBAC Admin Dashboard, and Phase C QA hardening** (`decision:20261204071813-implement-serverauthoritative-mailbox-rbac`): Added PostgreSQL RLS migration + atomic claim_mailbox_reward_tx RPC, server-authoritative Mailbox with full-inventory retention and WS push notifications, isolated /admin.html GameMaster Dashboard with server-enforced Admin/Moderator RBAC and Audit Logs, per-map 16-bit BGM sequen
- **PR 5 Synced 2.5D Ground Teleporter Pads** (`decision:20261204071448-pr-5-synced-25d`): Synced 36x28 2.5D ground teleporter pads and getRenderablePortalsForWorld() into gfx/05-mines-env with live verification confirming zero jump and unobstructed E-W/N-S passage.
- **PR 5 PA1 Mines, Town Notice Board & Env Props** (`decision:20261204065204-pr-5-pa1-mines`): Added 3-stage depleted regenerating craters on resources, sculpted Lore/Trial/Class Altar/Notice Board ([F] opens Journal), upgraded Guardian Statues, and verified zero runtime canvas allocations.

## Stale Files (Need Re-reading)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:DEV_LOG.md` (DEV_LOG.md)
- `file:index.html` (index.html)
- `file:server/coopServer.ts` (server/coopServer.ts)
- `file:server/inMemoryRepository.ts` (server/inMemoryRepository.ts)
- `file:server/playerDataRepository.ts` (server/playerDataRepository.ts)
- `file:src/admin/adminClient.ts` (src/admin/adminClient.ts)
- `file:src/config/api.ts` (src/config/api.ts)
- `file:src/game.ts` (src/game.ts)
- `file:src/net/accountClient.ts` (src/net/accountClient.ts)
- `file:src/net/cloudSaveClient.ts` (src/net/cloudSaveClient.ts)
- `file:src/net/mailboxClient.ts` (src/net/mailboxClient.ts)
- `file:src/net/protocol.ts` (src/net/protocol.ts)
- `file:src/ui/ChatPanel.ts` (src/ui/ChatPanel.ts)
- `file:src/ui/HomeScreen.ts` (src/ui/HomeScreen.ts)
- `file:src/ui/MailboxModal.ts` (src/ui/MailboxModal.ts)
- `file:style.css` (style.css)
- `file:supabase/config.toml` (supabase/config.toml)
- `file:tests/featureTests.ts` (tests/featureTests.ts)
- `file:src/admin/main.ts` (src/admin/main.ts)
- `file:src/audio/bgmSequencer.ts` (src/audio/bgmSequencer.ts)
- `file:src/data/enemies.ts` (src/data/enemies.ts)
- `file:src/data/tutorialSteps.ts` (src/data/tutorialSteps.ts)
- `file:src/data/worldConfig.ts` (src/data/worldConfig.ts)
- `file:src/graphics/enemyAtlas.ts` (src/graphics/enemyAtlas.ts)
- `file:src/graphics/pixelSprites.ts` (src/graphics/pixelSprites.ts)
- `file:src/main.ts` (src/main.ts)
- `file:src/systems/combat.ts` (src/systems/combat.ts)
- `file:src/ui/DialogueModal.ts` (src/ui/DialogueModal.ts)
- `file:src/ui/HUD.ts` (src/ui/HUD.ts)
- `file:src/ui/InventoryModal.ts` (src/ui/InventoryModal.ts)
- `file:src/ui/ItemReviewTooltip.ts` (src/ui/ItemReviewTooltip.ts)
- `file:src/ui/MobileTouchUI.ts` (src/ui/MobileTouchUI.ts)
- `file:src/world/spawner.ts` (src/world/spawner.ts)
- `file:.env.example` (.env.example)
- `file:README.md` (README.md)
- `file:package-lock.json` (package-lock.json)
- `file:package.json` (package.json)
- `file:src/data/hiddenItems.ts` (src/data/hiddenItems.ts)
- `file:src/data/items.ts` (src/data/items.ts)
- `file:src/data/lore.ts` (src/data/lore.ts)
- `file:src/data/progression.ts` (src/data/progression.ts)
- `file:src/data/quests.ts` (src/data/quests.ts)
- `file:src/data/recipes.ts` (src/data/recipes.ts)
- `file:src/data/sets.ts` (src/data/sets.ts)
- `file:src/data/types.ts` (src/data/types.ts)
- `file:src/data/weaponSkills.ts` (src/data/weaponSkills.ts)
- `file:src/graphics/codixelAtlas.ts` (src/graphics/codixelAtlas.ts)
- `file:src/graphics/colorRestoration.ts` (src/graphics/colorRestoration.ts)
- `file:src/graphics/itemIcons.ts` (src/graphics/itemIcons.ts)
- `file:src/graphics/paperDoll.ts` (src/graphics/paperDoll.ts)
- `file:src/graphics/pixelfxHeroModels.ts` (src/graphics/pixelfxHeroModels.ts)
- `file:src/graphics/portalModels.ts` (src/graphics/portalModels.ts)
- `file:src/graphics/ropeFrame.ts` (src/graphics/ropeFrame.ts)
- `file:src/systems/ItemEffectSystem.ts` (src/systems/ItemEffectSystem.ts)
- `file:src/systems/forgeSystem.ts` (src/systems/forgeSystem.ts)
- `file:src/systems/gachaSystem.ts` (src/systems/gachaSystem.ts)
