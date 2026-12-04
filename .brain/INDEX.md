# Project Brain Index
*Generated: 2026-12-04T10:26:17.985243+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (230 files)
- **public/** (39 files)
- **.agents/** (38 files)
- **(root)/** (19 files)
- **tests/** (18 files)

## Central Nodes
- `file:src/game.ts` (file, 121 links): Adds ModalId 'mailbox' | 'attendance' | 'events', KeyL/KeyO/KeyN bindings, badge counters, and LiveOps client wiring.
- `file:tests/featureTests.ts` (file, 87 links): Consolidated test harness running 106/106 suites including Phase 7.2-7.9 LiveOps integration and E2E checks.
- `file:DEV_LOG.md` (file, 44 links): Updated current stage snapshot and prepended Phase 7 (10/10) completion log entry with verified commit SHAs and test metrics.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `file:src/main.ts` (file, 39 links): Lazy-loads MailboxModalController, AttendanceModalController, and EventModalController from liveOpsController.
- `file:src/ui/HUD.ts` (file, 38 links): Wires #hud-btn-mailbox, #hud-btn-attendance, and #hud-btn-events with live claimable/unread badge counters.
- `file:server/coopServer.ts` (file, 38 links): Wires Phase 7 MailboxService, AttendanceService, EventService (real gameplay hooks), GiftCodeService, admin maintenance routes, and WS save_sync version deduplication.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/systems/saveSystem.ts` (file, 27 links): Adds applyAuthoritativeSave(save, version) with cloudEpoch bump to adopt server trade/guild save mutations cleanly without stale timer overwrites or 409 version conflicts.
- `file:src/ui/HomeScreen.ts` (file, 25 links): Updates controls guide keybinding hints so [G] documents Bang Hoi (Guild) and [K] documents Gacha.

## Recent Decisions
- **Complete Phase 7 LiveOps Architecture (10/10)** (`decision:20261204102522-complete-phase-7-liveops`): Delivered 10 stacked Phase 7 branches on 767a5dc: Mailbox safe-claim (partialClaim + save_sync), UTC+7 7-day attendance with class-aware Day 3/7 & gold catch-up, server-counted Live Events with bag->Mailbox fallback & non-tradable exclusives, rate-limited Gift Codes, admin CRUD/b
- **Phase 3 Server-Authoritative Escrow Trading, Guilds & [G]/[K] UI Split** (`decision:20261204083425-phase-3-serverauthoritative-escrow`): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- **Complete Phase 4 Map Registry, Server Loot/Pity & Migration** (`decision:20261204063529-complete-phase-4-map`): Completed all 15/15 Phase 4 deliverables across 4 stacked branches (4.1 9x4 server loot/pity, 4.2 JSON/CSV export & BALANCE.md, 4.3 Town save migration & backup/rollback, 4.4 consolidated suite & 100k Monte Carlo <= 5 sigma).
- **Add telegraphed elite counters and interrupt windows** (`decision:20261201085502-add-telegraphed-elite-counters`): Elite/Boss counter pressure is telegraphed and can be interrupted by charged attacks, weapon skills, or elemental reactions; attack style distinguishes light, heavy, and skill guard interactions while syncing counter state over Co-op.
- **Allocate Gateway map instances on the server** (`decision:20261201085010-allocate-gateway-map-instances`): The Gateway assigns stable map instances with a 20-player limit and scopes presence/area chat to server, map, and instance; WebSocket protocol v2 prevents older clients from silently misrouting.

## Stale Files (Need Re-reading)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.git` (.git)
- `file:index.html` (index.html)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:src/data/guildVaultMissionTypes.ts` (src/data/guildVaultMissionTypes.ts)
- `file:src/data/items.ts` (src/data/items.ts)
- `file:src/data/types.ts` (src/data/types.ts)
- `file:src/systems/tradeRules.ts` (src/systems/tradeRules.ts)
- `file:src/ui/tradeGuildController.ts` (src/ui/tradeGuildController.ts)
- `file:style.css` (style.css)
- `file:supabase/tests/rls.test.sql` (supabase/tests/rls.test.sql)
- `file:tests/phase3Tests.ts` (tests/phase3Tests.ts)
- `file:tests/phase4Tests.ts` (tests/phase4Tests.ts)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
- `file:preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md` (preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md)
- `file:preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md` (preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md)
- `file:preview for devs/2026-11-26-v3.0-new-items-preview.md` (preview for devs/2026-11-26-v3.0-new-items-preview.md)
- `file:render.yaml` (render.yaml)
- `file:scripts/build_digits_font.py` (scripts/build_digits_font.py)
- `file:scripts/exportMapDrops.ts` (scripts/exportMapDrops.ts)
- `file:scripts/extract_enemy_sprites.py` (scripts/extract_enemy_sprites.py)
- `file:src/assets/codixel-paperdoll.json` (src/assets/codixel-paperdoll.json)
- `file:src/config/api.ts` (src/config/api.ts)
- `file:src/data/exoticItems.ts` (src/data/exoticItems.ts)
- `file:src/data/gacha.ts` (src/data/gacha.ts)
- `file:src/data/lootTables.ts` (src/data/lootTables.ts)
- `file:src/graphics/enemyAtlas.ts` (src/graphics/enemyAtlas.ts)
- `file:src/graphics/heroSprites.ts` (src/graphics/heroSprites.ts)
- `file:src/graphics/pixelCraft.ts` (src/graphics/pixelCraft.ts)
- `file:src/graphics/tileRenderer.ts` (src/graphics/tileRenderer.ts)
- `file:src/graphics/worldSprites.ts` (src/graphics/worldSprites.ts)
- `file:src/systems/combat.ts` (src/systems/combat.ts)
- `file:src/ui/pixelLogo.ts` (src/ui/pixelLogo.ts)
- `file:src/vfx/pixelfx/fx/pixtel/hex-shield.js` (src/vfx/pixelfx/fx/pixtel/hex-shield.js)
- `file:src/vfx/pixelfx/fx/pixtel/leaf-storm.js` (src/vfx/pixelfx/fx/pixtel/leaf-storm.js)
- `file:src/vfx/pixelfx/fx/pixtel/rainbow-burst.js` (src/vfx/pixelfx/fx/pixtel/rainbow-burst.js)
- `file:src/vfx/pixelfx/fx/pixtel/sonic-wave.js` (src/vfx/pixelfx/fx/pixtel/sonic-wave.js)
- `file:src/world/spawner.ts` (src/world/spawner.ts)
- `file:.agents/skills/codixel/LICENSE` (.agents/skills/codixel/LICENSE)
- `file:.agents/skills/codixel/SKILL.md` (.agents/skills/codixel/SKILL.md)
- `file:.agents/skills/codixel/core/pixel.js` (.agents/skills/codixel/core/pixel.js)
- `file:.agents/skills/pixelfx/LICENSE` (.agents/skills/pixelfx/LICENSE)
- `file:.agents/skills/pixelfx/references/AUTHORING.md` (.agents/skills/pixelfx/references/AUTHORING.md)
- `file:.agents/skills/pixelfx/references/CATALOG.md` (.agents/skills/pixelfx/references/CATALOG.md)
- `file:.agents/skills/pixelfx/scripts/act.mjs` (.agents/skills/pixelfx/scripts/act.mjs)
- `file:.agents/skills/pixelfx/scripts/check.mjs` (.agents/skills/pixelfx/scripts/check.mjs)
- `file:.agents/skills/pixelfx/scripts/compare.mjs` (.agents/skills/pixelfx/scripts/compare.mjs)
- `file:.agents/skills/pixelfx/scripts/lib/fxlib.mjs` (.agents/skills/pixelfx/scripts/lib/fxlib.mjs)
