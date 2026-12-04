# Project Brain Index
*Generated: 2026-12-04T12:59:57.615014+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (243 files)
- **public/** (43 files)
- **.agents/** (38 files)
- **docs/** (29 files)
- **tests/** (25 files)

## Central Nodes
- `file:src/game.ts` (file, 125 links): Wires unlockedPortalIds, evaluatePortalAccess, item/gold seal consumption, dungeonChallengeTier, active-map NPC rendering, and DialogueGameBridge hooks.
- `file:DEV_LOG.md` (file, 46 links): Prepends v3.9.5-redesign log entry for progressive 10-map chain, 8 portal seals, Dungeon Gate, Anti-Snowball, and 10 regional NPCs.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/data/maps.ts` (file, 24 links): Expands MAP_CATALOG to 10 maps including dungeon_sanctum and replaces town shortcuts with the linear 8-link progression chain plus town_to_dungeon.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `file:src/net/protocol.ts` (file, 21 links): Bumps WS_PROTOCOL_VERSION to 3 and defines client/server WebSocket schemas for escrow trading, authoritative save_sync, guild_event notifications, and PlayerNetSnapshot guildTag/combat flags.
- `file:src/ui/DialogueModal.ts` (file, 18 links): Implements interactive service panels and DialogueGameBridge actions for all 10 regional specialist NPCs alongside town NPCs.
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source
- `file:README.md` (file, 17 links): Updated main README with Phase 4, Phase 3, and Phase 7 LiveOps features, HUD hotkeys ([L]/[O]/[N]/[G]/[K]), and expanded project file tree.

## Recent Decisions
- **Replace open 4-corner town shortcuts with 10-map sealed progression, Spawn Dungeon stat gate, Anti-Snowball, and 10 regional NPCs** (`decision:20261204125956-replace-open-4corner-town`): Enclosed starter town + outskirts (Lv1-2), 8 escalating PORTAL_UNLOCK_RULES, repeatable town_to_dungeon stat+level gate (Lv>=10, ATK+MAG>=75, DEF>=35, MaxHP>=480), Boss 1-3 tier attenuation + Soft Level-Tier Gear Sync + 18% boss hit cap, and 10 functional regional NPCs.
- **Redesign Steps 2-3 Proposal (Awaiting Step 4 Approval)** (`decision:20261204113659-redesign-steps-23-proposal`): Authored DESIGN_RESEARCH.md and GAME_DESIGN.md presenting Lean (A), Balanced Live-RPG (B recommended), and Full Expansion (C) options without modifying gameplay code
- **Redesign Step 1 Typography Pairing (Be Vietnam Pro + Pixelify Sans)** (`decision:20261204113106-redesign-step-1-typography`): Separated Be Vietnam Pro (SIL OFL) for readable Vietnamese UI/prose/Wiki from Pixelify Sans/PixTel Digits for numeric counters and badges, with even >=12px sizes and user font scale presets
- **Phase 6 Wiki Completion (8/8)** (`decision:20261204111328-phase-6-wiki-completion`): Completed Phase 6 multi-entry /wiki SPA, auto-catalog, 6 guides, unauthenticated live endpoints without PII leak, SEO sitemap, and full E2E verification
- **Complete Phase 7 LiveOps Architecture (10/10)** (`decision:20261204102522-complete-phase-7-liveops`): Delivered 10 stacked Phase 7 branches on 767a5dc: Mailbox safe-claim (partialClaim + save_sync), UTC+7 7-day attendance with class-aware Day 3/7 & gold catch-up, server-counted Live Events with bag->Mailbox fallback & non-tradable exclusives, rate-limited Gift Codes, admin CRUD/b

## Stale Files (Need Re-reading)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.git` (.git)
- `file:docs/CREDITS.md` (docs/CREDITS.md)
- `file:docs/DESIGN_RESEARCH.md` (docs/DESIGN_RESEARCH.md)
- `file:docs/wiki-guides/first-7-days.md` (docs/wiki-guides/first-7-days.md)
- `file:preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md` (preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md)
- `file:preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md` (preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md)
- `file:preview for devs/2026-11-26-v3.0-new-items-preview.md` (preview for devs/2026-11-26-v3.0-new-items-preview.md)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
- `file:public/sitemap.xml` (public/sitemap.xml)
- `file:scripts/buildWikiData.ts` (scripts/buildWikiData.ts)
- `file:scripts/build_digits_font.py` (scripts/build_digits_font.py)
- `file:scripts/exportMapDrops.ts` (scripts/exportMapDrops.ts)
- `file:scripts/extract_enemy_sprites.py` (scripts/extract_enemy_sprites.py)
- `file:src/assets/codixel-paperdoll.json` (src/assets/codixel-paperdoll.json)
- `file:src/audio/chiptuneSynth.ts` (src/audio/chiptuneSynth.ts)
- `file:src/data/exoticItems.ts` (src/data/exoticItems.ts)
- `file:src/data/gacha.ts` (src/data/gacha.ts)
- `file:src/data/hiddenItems.ts` (src/data/hiddenItems.ts)
- `file:src/data/lootTables.ts` (src/data/lootTables.ts)
- `file:src/data/types.ts` (src/data/types.ts)
- `file:src/data/worldConfig.ts` (src/data/worldConfig.ts)
- `file:src/graphics/enemyAtlas.ts` (src/graphics/enemyAtlas.ts)
- `file:src/graphics/heroSprites.ts` (src/graphics/heroSprites.ts)
- `file:src/graphics/pixelCraft.ts` (src/graphics/pixelCraft.ts)
- `file:src/graphics/tileRenderer.ts` (src/graphics/tileRenderer.ts)
- `file:src/systems/combat.ts` (src/systems/combat.ts)
- `file:src/systems/inventorySystem.ts` (src/systems/inventorySystem.ts)
- `file:src/systems/saveSystem.ts` (src/systems/saveSystem.ts)
- `file:src/ui/HUD.ts` (src/ui/HUD.ts)
- `file:src/ui/QuestJournalModal.ts` (src/ui/QuestJournalModal.ts)
- `file:src/ui/pixelLogo.ts` (src/ui/pixelLogo.ts)
- `file:src/utils/typography.ts` (src/utils/typography.ts)
- `file:src/vfx/pixelfx/fx/pixtel/hex-shield.js` (src/vfx/pixelfx/fx/pixtel/hex-shield.js)
- `file:src/vfx/pixelfx/fx/pixtel/leaf-storm.js` (src/vfx/pixelfx/fx/pixtel/leaf-storm.js)
- `file:src/vfx/pixelfx/fx/pixtel/rainbow-burst.js` (src/vfx/pixelfx/fx/pixtel/rainbow-burst.js)
- `file:src/vfx/pixelfx/fx/pixtel/sonic-wave.js` (src/vfx/pixelfx/fx/pixtel/sonic-wave.js)
- `file:src/wiki/guidesData.ts` (src/wiki/guidesData.ts)
- `file:src/world/interactables.ts` (src/world/interactables.ts)
- `file:src/world/mapInstanceLayout.ts` (src/world/mapInstanceLayout.ts)
- `file:src/world/spawner.ts` (src/world/spawner.ts)
- `file:src/world/worldMap.ts` (src/world/worldMap.ts)
