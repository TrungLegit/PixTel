# Project Brain Index
*Generated: 2026-12-04T09:54:58.828190+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (221 files)
- **.agents/** (38 files)
- **public/** (38 files)
- **(root)/** (19 files)
- **scripts/** (14 files)

## Central Nodes
- `file:src/game.ts` (file, 120 links): Integrated expansion Boss Lock arenas, Co-op Host->Guest mapId sync, expansion drop lookups, mobile joystick walk/aim, and unified downed ally revive detection.
- `file:tests/featureTests.ts` (file, 77 links): Added Suite 35 regression tests covering BUG 01-16 and updated BOSS_ARENAS/ENEMIES expansion boss assertions (40/40 suites).
- `file:DEV_LOG.md` (file, 44 links): Updated current snapshot and prepended PIXTEL v3.9.3 16-bug stabilization log entry.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:server/coopServer.ts` (file, 31 links): Added Gateway 4001 session takeover on reconnect, 31 HeroAttackKind whitelist, Co-op mapId relay sanitization, and public GET /api/items/overrides.
- `file:style.css` (file, 29 links): Fixed Mobile Forge #forge-content collapse, 0px HUD/Chat/Tutorial/Party overlap across desktop and mobile viewports, 44px touch targets, and Gacha mobile scroll.
- `file:src/data/maps.ts` (file, 25 links): Added per-map expansion bossIds, bossArenas metadata, and getBossArenaForMap() helper.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source
- `file:src/graphics/tileRenderer.ts` (file, 16 links): Selects map-specific procedural tile atlases for standalone WorldMap instances and overview colors.

## Recent Decisions
- **PIXTEL v3.9.3 Full 16-Bug Stabilization and Multi-Device QA** (`decision:20261204095436-pixtel-v393-full-16bug`): Separated 4 unique expansion boss IDs and per-map bossArenas, indexed MAP_ENEMY_DROP_TABLES by MapId, synchronized Co-op mapId Host->Guest, eliminated Mobile Forge collapse & HUD/Chat overlaps (0px overlap across PC/Mobile), added idempotent BGM auto-unlock, SaveSystem pending fl
- **Final Super Admin GitHub OAuth Whitelist** (`decision:20261204074640-final-super-admin-github`): Admin authentication uses server-side GitHub OAuth verified strictly by immutable numeric GitHub User IDs for exactly 3 Super Admins (TrungLegit=152249507, chu0n6-iot=353653686, lukhachyaros=78089650) with equal permissions, explicit username mismatch confirmation, independent SH
- **Implement server-authoritative Mailbox, RBAC Admin Dashboard, and Phase C QA hardening** (`decision:20261204071813-implement-serverauthoritative-mailbox-rbac`): Added PostgreSQL RLS migration + atomic claim_mailbox_reward_tx RPC, server-authoritative Mailbox with full-inventory retention and WS push notifications, isolated /admin.html GameMaster Dashboard with server-enforced Admin/Moderator RBAC and Audit Logs, per-map 16-bit BGM sequen
- **PR 5 Synced 2.5D Ground Teleporter Pads** (`decision:20261204071448-pr-5-synced-25d`): Synced 36x28 2.5D ground teleporter pads and getRenderablePortalsForWorld() into gfx/05-mines-env with live verification confirming zero jump and unobstructed E-W/N-S passage.
- **PR 5 PA1 Mines, Town Notice Board & Env Props** (`decision:20261204065204-pr-5-pa1-mines`): Added 3-stage depleted regenerating craters on resources, sculpted Lore/Trial/Class Altar/Notice Board ([F] opens Journal), upgraded Guardian Statues, and verified zero runtime canvas allocations.

## Stale Files (Need Re-reading)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:src/admin/main.ts` (src/admin/main.ts)
- `file:src/audio/bgmSequencer.ts` (src/audio/bgmSequencer.ts)
- `file:src/data/enemies.ts` (src/data/enemies.ts)
- `file:src/data/tutorialSteps.ts` (src/data/tutorialSteps.ts)
- `file:src/data/worldConfig.ts` (src/data/worldConfig.ts)
- `file:src/graphics/enemyAtlas.ts` (src/graphics/enemyAtlas.ts)
- `file:src/graphics/pixelSprites.ts` (src/graphics/pixelSprites.ts)
- `file:src/main.ts` (src/main.ts)
- `file:src/net/gameGatewayClient.ts` (src/net/gameGatewayClient.ts)
- `file:src/net/protocol.ts` (src/net/protocol.ts)
- `file:src/systems/combat.ts` (src/systems/combat.ts)
- `file:src/systems/saveSystem.ts` (src/systems/saveSystem.ts)
- `file:src/ui/ChatPanel.ts` (src/ui/ChatPanel.ts)
- `file:src/ui/DialogueModal.ts` (src/ui/DialogueModal.ts)
- `file:src/ui/HUD.ts` (src/ui/HUD.ts)
- `file:src/ui/HomeScreen.ts` (src/ui/HomeScreen.ts)
- `file:src/ui/InventoryModal.ts` (src/ui/InventoryModal.ts)
- `file:src/ui/ItemReviewTooltip.ts` (src/ui/ItemReviewTooltip.ts)
- `file:src/ui/MailboxModal.ts` (src/ui/MailboxModal.ts)
- `file:src/ui/MobileTouchUI.ts` (src/ui/MobileTouchUI.ts)
- `file:src/world/spawner.ts` (src/world/spawner.ts)
- `file:.env.example` (.env.example)
- `file:README.md` (README.md)
- `file:index.html` (index.html)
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
- `file:src/systems/inventorySystem.ts` (src/systems/inventorySystem.ts)
- `file:src/systems/questSystem.ts` (src/systems/questSystem.ts)
- `file:src/types/item.ts` (src/types/item.ts)
- `file:src/ui/ClassSelect.ts` (src/ui/ClassSelect.ts)
- `file:src/ui/CoopModal.ts` (src/ui/CoopModal.ts)
- `file:src/ui/CutsceneModal.ts` (src/ui/CutsceneModal.ts)
- `file:src/ui/ForgeModal.ts` (src/ui/ForgeModal.ts)
- `file:src/ui/GachaModal.ts` (src/ui/GachaModal.ts)
- `file:src/ui/QuestJournalModal.ts` (src/ui/QuestJournalModal.ts)
- `file:src/ui/StorageChestModal.ts` (src/ui/StorageChestModal.ts)
- `file:src/ui/TutorialModal.ts` (src/ui/TutorialModal.ts)
- `file:src/ui/WorldMapModal.ts` (src/ui/WorldMapModal.ts)
- `file:src/vfx/vfxManager.ts` (src/vfx/vfxManager.ts)
