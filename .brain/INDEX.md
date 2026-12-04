# Project Brain Index
*Generated: 2026-12-04T08:30:17.892093+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (221 files)
- **.agents/** (38 files)
- **public/** (38 files)
- **(root)/** (19 files)
- **scripts/** (14 files)

## Central Nodes
- `file:DEV_LOG.md` (file, 44 links): Team development log updated with PIXTEL v3.9.2 production auth fallback and GitHub OAuth Admin connector fixes.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:server/coopServer.ts` (file, 29 links): Game server hosting WebSocket Co-op/Gateway, Mailbox REST API, GitHub OAuth Super Admin auth endpoints, unified RBAC Admin API, and session management.
- `file:src/ui/HomeScreen.ts` (file, 24 links): Title screen supporting Guest mode, Supabase-direct player login when Render backend is unconfigured, shard selection, and super_admin badge.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source
- `file:src/graphics/tileRenderer.ts` (file, 16 links): Selects map-specific procedural tile atlases for standalone WorldMap instances and overview colors.
- `decision:20261201071614-add-runtime-portals-over` (decision, 16 links): Implement level-gated portal interactions and map-scoped drop lookup using current biome regions, preserving the existing seamless WorldMap and coordinate-based saves until dedicated map-instance generation is safe.
- `file:src/config/api.ts` (file, 13 links): Centralized API/WS URL resolver with runtime localStorage override support and hasBackendApi detection for static GitHub Pages fallback.
- `decision:20261201010033-add-additive-solo-trials` (decision, 13 links): Keep solo challenge and cosmetic progress in an optional sanitized progression save namespace; define trial and chronicle catalogs separately, use existing world interactions and statistics, and leave item/enemy schemas unchanged.

## Recent Decisions
- **Final Super Admin GitHub OAuth Whitelist** (`decision:20261204074640-final-super-admin-github`): Admin authentication uses server-side GitHub OAuth verified strictly by immutable numeric GitHub User IDs for exactly 3 Super Admins (TrungLegit=152249507, chu0n6-iot=353653686, lukhachyaros=78089650) with equal permissions, explicit username mismatch confirmation, independent SH
- **Implement server-authoritative Mailbox, RBAC Admin Dashboard, and Phase C QA hardening** (`decision:20261204071813-implement-serverauthoritative-mailbox-rbac`): Added PostgreSQL RLS migration + atomic claim_mailbox_reward_tx RPC, server-authoritative Mailbox with full-inventory retention and WS push notifications, isolated /admin.html GameMaster Dashboard with server-enforced Admin/Moderator RBAC and Audit Logs, per-map 16-bit BGM sequen
- **PR 5 Synced 2.5D Ground Teleporter Pads** (`decision:20261204071448-pr-5-synced-25d`): Synced 36x28 2.5D ground teleporter pads and getRenderablePortalsForWorld() into gfx/05-mines-env with live verification confirming zero jump and unobstructed E-W/N-S passage.
- **PR 5 PA1 Mines, Town Notice Board & Env Props** (`decision:20261204065204-pr-5-pa1-mines`): Added 3-stage depleted regenerating craters on resources, sculpted Lore/Trial/Class Altar/Notice Board ([F] opens Journal), upgraded Guardian Statues, and verified zero runtime canvas allocations.
- **PR 4 PA1 Biome Portal Archways** (`decision:20261204063548-pr-4-pa1-biome`): Replaced 14x8 fillRect portals with 36x42 carved rune arches sharing WAYPOINT_THEMES stone palettes, 4-frame swirling dimensional vortices, red seal chains when level-locked, and ASCII-safe mini hover plaques.

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.env.example` (.env.example)
- `file:README.md` (README.md)
- `file:index.html` (index.html)
- `file:package-lock.json` (package-lock.json)
- `file:package.json` (package.json)
- `file:src/data/hiddenItems.ts` (src/data/hiddenItems.ts)
- `file:src/data/items.ts` (src/data/items.ts)
- `file:src/data/lootTables.ts` (src/data/lootTables.ts)
- `file:src/data/lore.ts` (src/data/lore.ts)
- `file:src/data/maps.ts` (src/data/maps.ts)
- `file:src/data/progression.ts` (src/data/progression.ts)
- `file:src/data/quests.ts` (src/data/quests.ts)
- `file:src/data/recipes.ts` (src/data/recipes.ts)
- `file:src/data/sets.ts` (src/data/sets.ts)
- `file:src/data/tutorialSteps.ts` (src/data/tutorialSteps.ts)
- `file:src/data/types.ts` (src/data/types.ts)
- `file:src/data/weaponSkills.ts` (src/data/weaponSkills.ts)
- `file:src/data/worldConfig.ts` (src/data/worldConfig.ts)
- `file:src/game.ts` (src/game.ts)
- `file:src/graphics/codixelAtlas.ts` (src/graphics/codixelAtlas.ts)
- `file:src/graphics/colorRestoration.ts` (src/graphics/colorRestoration.ts)
- `file:src/graphics/itemIcons.ts` (src/graphics/itemIcons.ts)
- `file:src/graphics/paperDoll.ts` (src/graphics/paperDoll.ts)
- `file:src/graphics/pixelSprites.ts` (src/graphics/pixelSprites.ts)
- `file:src/graphics/pixelfxHeroModels.ts` (src/graphics/pixelfxHeroModels.ts)
- `file:src/graphics/portalModels.ts` (src/graphics/portalModels.ts)
- `file:src/graphics/ropeFrame.ts` (src/graphics/ropeFrame.ts)
- `file:src/systems/ItemEffectSystem.ts` (src/systems/ItemEffectSystem.ts)
- `file:src/systems/combat.ts` (src/systems/combat.ts)
- `file:src/systems/forgeSystem.ts` (src/systems/forgeSystem.ts)
- `file:src/systems/gachaSystem.ts` (src/systems/gachaSystem.ts)
- `file:src/systems/inventorySystem.ts` (src/systems/inventorySystem.ts)
- `file:src/systems/questSystem.ts` (src/systems/questSystem.ts)
- `file:src/systems/saveSystem.ts` (src/systems/saveSystem.ts)
- `file:src/types/item.ts` (src/types/item.ts)
- `file:src/ui/ChatPanel.ts` (src/ui/ChatPanel.ts)
- `file:src/ui/ClassSelect.ts` (src/ui/ClassSelect.ts)
- `file:src/ui/CoopModal.ts` (src/ui/CoopModal.ts)
- `file:src/ui/CutsceneModal.ts` (src/ui/CutsceneModal.ts)
- `file:src/ui/DialogueModal.ts` (src/ui/DialogueModal.ts)
- `file:src/ui/ForgeModal.ts` (src/ui/ForgeModal.ts)
- `file:src/ui/GachaModal.ts` (src/ui/GachaModal.ts)
- `file:src/ui/HUD.ts` (src/ui/HUD.ts)
- `file:src/ui/InventoryModal.ts` (src/ui/InventoryModal.ts)
- `file:src/ui/ItemReviewTooltip.ts` (src/ui/ItemReviewTooltip.ts)
- `file:src/ui/MobileTouchUI.ts` (src/ui/MobileTouchUI.ts)
- `file:src/ui/QuestJournalModal.ts` (src/ui/QuestJournalModal.ts)
- `file:src/ui/StorageChestModal.ts` (src/ui/StorageChestModal.ts)
- `file:src/ui/TutorialModal.ts` (src/ui/TutorialModal.ts)
- `file:src/ui/WorldMapModal.ts` (src/ui/WorldMapModal.ts)
- `file:src/vfx/vfxManager.ts` (src/vfx/vfxManager.ts)
- `file:src/vite-env.d.ts` (src/vite-env.d.ts)
- `file:src/world/entities.ts` (src/world/entities.ts)
- `file:src/world/interactables.ts` (src/world/interactables.ts)
- `file:src/world/mapInstanceLayout.ts` (src/world/mapInstanceLayout.ts)
