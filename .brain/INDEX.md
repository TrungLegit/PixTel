# Project Brain Index
*Generated: 2026-12-04T11:14:15.514535+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (240 files)
- **public/** (43 files)
- **.agents/** (38 files)
- **tests/** (23 files)
- **(root)/** (20 files)

## Central Nodes
- `file:src/game.ts` (file, 121 links): Adds ModalId 'mailbox' | 'attendance' | 'events', KeyL/KeyO/KeyN bindings, badge counters, and LiveOps client wiring.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `file:src/main.ts` (file, 39 links): Lazy-loads MailboxModalController, AttendanceModalController, and EventModalController from liveOpsController.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/systems/saveSystem.ts` (file, 27 links): Adds applyAuthoritativeSave(save, version) with cloudEpoch bump to adopt server trade/guild save mutations cleanly without stale timer overwrites or 409 version conflicts.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `file:src/net/protocol.ts` (file, 21 links): Bumps WS_PROTOCOL_VERSION to 3 and defines client/server WebSocket schemas for escrow trading, authoritative save_sync, guild_event notifications, and PlayerNetSnapshot guildTag/combat flags.
- `file:src/world/interactables.ts` (file, 18 links): Updates Town Gacha Altar world prompt hint to reflect [F]/[K] Gacha keybinding alongside [G] Guild.
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source
- `file:README.md` (file, 17 links): Updated main README with Phase 4, Phase 3, and Phase 7 LiveOps features, HUD hotkeys ([L]/[O]/[N]/[G]/[K]), and expanded project file tree.

## Recent Decisions
- **Phase 6 Wiki Completion (8/8)** (`decision:20261204111328-phase-6-wiki-completion`): Completed Phase 6 multi-entry /wiki SPA, auto-catalog, 6 guides, unauthenticated live endpoints without PII leak, SEO sitemap, and full E2E verification
- **Complete Phase 7 LiveOps Architecture (10/10)** (`decision:20261204102522-complete-phase-7-liveops`): Delivered 10 stacked Phase 7 branches on 767a5dc: Mailbox safe-claim (partialClaim + save_sync), UTC+7 7-day attendance with class-aware Day 3/7 & gold catch-up, server-counted Live Events with bag->Mailbox fallback & non-tradable exclusives, rate-limited Gift Codes, admin CRUD/b
- **Phase 3 Server-Authoritative Escrow Trading, Guilds & [G]/[K] UI Split** (`decision:20261204083425-phase-3-serverauthoritative-escrow`): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- **Complete Phase 4 Map Registry, Server Loot/Pity & Migration** (`decision:20261204063529-complete-phase-4-map`): Completed all 15/15 Phase 4 deliverables across 4 stacked branches (4.1 9x4 server loot/pity, 4.2 JSON/CSV export & BALANCE.md, 4.3 Town save migration & backup/rollback, 4.4 consolidated suite & 100k Monte Carlo <= 5 sigma).
- **Add telegraphed elite counters and interrupt windows** (`decision:20261201085502-add-telegraphed-elite-counters`): Elite/Boss counter pressure is telegraphed and can be interrupted by charged attacks, weapon skills, or elemental reactions; attack style distinguishes light, heavy, and skill guard interactions while syncing counter state over Co-op.

## Stale Files (Need Re-reading)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.github/workflows/deploy-pages.yml` (.github/workflows/deploy-pages.yml)
- `file:DEV_LOG.md` (DEV_LOG.md)
- `file:docs/PROGRESS.md` (docs/PROGRESS.md)
- `file:index.html` (index.html)
- `file:package.json` (package.json)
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
- `file:src/ui/ItemReviewTooltip.ts` (src/ui/ItemReviewTooltip.ts)
- `file:src/ui/TutorialModal.ts` (src/ui/TutorialModal.ts)
- `file:src/ui/liveOpsController.ts` (src/ui/liveOpsController.ts)
- `file:src/ui/pixelLogo.ts` (src/ui/pixelLogo.ts)
- `file:src/vfx/pixelfx/fx/pixtel/hex-shield.js` (src/vfx/pixelfx/fx/pixtel/hex-shield.js)
- `file:src/vfx/pixelfx/fx/pixtel/leaf-storm.js` (src/vfx/pixelfx/fx/pixtel/leaf-storm.js)
- `file:src/vfx/pixelfx/fx/pixtel/rainbow-burst.js` (src/vfx/pixelfx/fx/pixtel/rainbow-burst.js)
- `file:src/vfx/pixelfx/fx/pixtel/sonic-wave.js` (src/vfx/pixelfx/fx/pixtel/sonic-wave.js)
- `file:tests/featureTests.ts` (tests/featureTests.ts)
- `file:tests/phase7MailboxTests.ts` (tests/phase7MailboxTests.ts)
- `file:tests/phase7Tests.ts` (tests/phase7Tests.ts)
- `file:vite.config.ts` (vite.config.ts)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:src/data/guildVaultMissionTypes.ts` (src/data/guildVaultMissionTypes.ts)
- `file:src/data/items.ts` (src/data/items.ts)
- `file:src/data/types.ts` (src/data/types.ts)
- `file:src/systems/tradeRules.ts` (src/systems/tradeRules.ts)
- `file:src/ui/tradeGuildController.ts` (src/ui/tradeGuildController.ts)
- `file:style.css` (style.css)
