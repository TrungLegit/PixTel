# Project Brain Index
*Generated: 2026-12-04T11:37:01.437478+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (241 files)
- **public/** (43 files)
- **.agents/** (38 files)
- **docs/** (29 files)
- **tests/** (24 files)

## Central Nodes
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/systems/saveSystem.ts` (file, 27 links): Adds applyAuthoritativeSave(save, version) with cloudEpoch bump to adopt server trade/guild save mutations cleanly without stale timer overwrites or 409 version conflicts.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `file:src/net/protocol.ts` (file, 21 links): Bumps WS_PROTOCOL_VERSION to 3 and defines client/server WebSocket schemas for escrow trading, authoritative save_sync, guild_event notifications, and PlayerNetSnapshot guildTag/combat flags.
- `file:src/world/interactables.ts` (file, 18 links): Updates Town Gacha Altar world prompt hint to reflect [F]/[K] Gacha keybinding alongside [G] Guild.
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source
- `file:README.md` (file, 17 links): Updated main README with Phase 4, Phase 3, and Phase 7 LiveOps features, HUD hotkeys ([L]/[O]/[N]/[G]/[K]), and expanded project file tree.
- `file:src/net/gameGatewayClient.ts` (file, 16 links): Extends GameGatewayClient (WS v3) with raw trade message dispatch, save_sync and guild_event listeners, guild chat routing, and combat/bossActive/guildTag presence fields.
- `decision:20261201071614-add-runtime-portals-over` (decision, 16 links): Implement level-gated portal interactions and map-scoped drop lookup using current biome regions, preserving the existing seamless WorldMap and coordinate-based saves until dedicated map-instance generation is safe.

## Recent Decisions
- **Redesign Steps 2-3 Proposal (Awaiting Step 4 Approval)** (`decision:20261204113659-redesign-steps-23-proposal`): Authored DESIGN_RESEARCH.md and GAME_DESIGN.md presenting Lean (A), Balanced Live-RPG (B recommended), and Full Expansion (C) options without modifying gameplay code
- **Redesign Step 1 Typography Pairing (Be Vietnam Pro + Pixelify Sans)** (`decision:20261204113106-redesign-step-1-typography`): Separated Be Vietnam Pro (SIL OFL) for readable Vietnamese UI/prose/Wiki from Pixelify Sans/PixTel Digits for numeric counters and badges, with even >=12px sizes and user font scale presets
- **Phase 6 Wiki Completion (8/8)** (`decision:20261204111328-phase-6-wiki-completion`): Completed Phase 6 multi-entry /wiki SPA, auto-catalog, 6 guides, unauthenticated live endpoints without PII leak, SEO sitemap, and full E2E verification
- **Complete Phase 7 LiveOps Architecture (10/10)** (`decision:20261204102522-complete-phase-7-liveops`): Delivered 10 stacked Phase 7 branches on 767a5dc: Mailbox safe-claim (partialClaim + save_sync), UTC+7 7-day attendance with class-aware Day 3/7 & gold catch-up, server-counted Live Events with bag->Mailbox fallback & non-tradable exclusives, rate-limited Gift Codes, admin CRUD/b
- **Phase 3 Server-Authoritative Escrow Trading, Guilds & [G]/[K] UI Split** (`decision:20261204083425-phase-3-serverauthoritative-escrow`): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:DEV_LOG.md` (DEV_LOG.md)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
- `file:index.html` (index.html)
- `file:package-lock.json` (package-lock.json)
- `file:package.json` (package.json)
- `file:src/game.ts` (src/game.ts)
- `file:src/main.ts` (src/main.ts)
- `file:src/ui/AttendanceModal.ts` (src/ui/AttendanceModal.ts)
- `file:src/ui/CoopModal.ts` (src/ui/CoopModal.ts)
- `file:src/ui/EventModal.ts` (src/ui/EventModal.ts)
- `file:src/ui/ForgeModal.ts` (src/ui/ForgeModal.ts)
- `file:src/ui/GachaModal.ts` (src/ui/GachaModal.ts)
- `file:src/ui/MailboxModal.ts` (src/ui/MailboxModal.ts)
- `file:src/ui/QuestJournalModal.ts` (src/ui/QuestJournalModal.ts)
- `file:src/ui/TutorialModal.ts` (src/ui/TutorialModal.ts)
- `file:src/ui/WorldMapModal.ts` (src/ui/WorldMapModal.ts)
- `file:src/ui/liveOpsStyles.ts` (src/ui/liveOpsStyles.ts)
- `file:src/ui/tradeGuildStyles.ts` (src/ui/tradeGuildStyles.ts)
- `file:src/vfx/pixelfx/core/font.js` (src/vfx/pixelfx/core/font.js)
- `file:src/vfx/vfxManager.ts` (src/vfx/vfxManager.ts)
- `file:src/wiki/wikiApp.ts` (src/wiki/wikiApp.ts)
- `file:src/wiki/wikiStyles.ts` (src/wiki/wikiStyles.ts)
- `file:style.css` (style.css)
- `file:tests/featureTests.ts` (tests/featureTests.ts)
- `file:wiki/index.html` (wiki/index.html)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
- `file:.github/workflows/deploy-pages.yml` (.github/workflows/deploy-pages.yml)
- `file:docs/PROGRESS.md` (docs/PROGRESS.md)
- `file:preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md` (preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md)
- `file:preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md` (preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md)
- `file:preview for devs/2026-11-26-v3.0-new-items-preview.md` (preview for devs/2026-11-26-v3.0-new-items-preview.md)
- `file:public/sw.js` (public/sw.js)
- `file:scripts/build_digits_font.py` (scripts/build_digits_font.py)
- `file:scripts/extract_enemy_sprites.py` (scripts/extract_enemy_sprites.py)
- `file:server/coopServer.ts` (server/coopServer.ts)
- `file:server/eventService.ts` (server/eventService.ts)
- `file:server/playerDataError.ts` (server/playerDataError.ts)
- `file:server/playerDataRepository.ts` (server/playerDataRepository.ts)
- `file:src/assets/codixel-paperdoll.json` (src/assets/codixel-paperdoll.json)
- `file:src/data/eventItemCatalog.ts` (src/data/eventItemCatalog.ts)
- `file:src/data/eventItems.ts` (src/data/eventItems.ts)
- `file:src/data/exoticItems.ts` (src/data/exoticItems.ts)
- `file:src/data/gacha.ts` (src/data/gacha.ts)
- `file:src/graphics/enemyAtlas.ts` (src/graphics/enemyAtlas.ts)
- `file:src/graphics/pixelCraft.ts` (src/graphics/pixelCraft.ts)
- `file:src/graphics/tileRenderer.ts` (src/graphics/tileRenderer.ts)
- `file:src/ui/HUD.ts` (src/ui/HUD.ts)
- `file:src/ui/HomeScreen.ts` (src/ui/HomeScreen.ts)
- `file:src/ui/InventoryModal.ts` (src/ui/InventoryModal.ts)
