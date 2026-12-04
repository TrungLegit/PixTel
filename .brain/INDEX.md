# Project Brain Index
*Generated: 2026-12-04T06:36:18.832175+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (208 files)
- **public/** (39 files)
- **.agents/** (38 files)
- **(root)/** (19 files)
- **scripts/** (14 files)

## Central Nodes
- `file:tests/featureTests.ts` (file, 74 links): Wires runPhase4Suite once in async runner to execute all Phase 4 suites without duplication; keeps GachaSystem Hard Pity 25 test strict.
- `file:DEV_LOG.md` (file, 43 links): Updates current project snapshot and prepends Phase 4 (15/15) completion record listing all 4 stacked Phase 4 branches and verified test/build metrics.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source
- `decision:20261201071614-add-runtime-portals-over` (decision, 16 links): Implement level-gated portal interactions and map-scoped drop lookup using current biome regions, preserving the existing seamless WorldMap and coordinate-based saves until dedicated map-instance generation is safe.
- `decision:20261201010033-add-additive-solo-trials` (decision, 13 links): Keep solo challenge and cosmetic progress in an optional sanitized progression save namespace; define trial and chronicle catalogs separately, use existing world interactions and statistics, and leave item/enemy schemas unchanged.
- `decision:20261129143619-guided-quest-progression-and` (decision, 12 links): Auto-accept sequential main quests and guide players toward active objectives; use the sender's known co-op level for damage and apply level-gap and late-biome enemy scaling.
- `decision:20261201061434-persist-gateway-social-and` (decision, 11 links): Store friend/block relationships, player reports, and timed chat mutes in RLS-protected tables; expose them only through authenticated server APIs and server-authoritative Gateway filtering.
- `file:docs/PROGRESS.md` (file, 10 links): Marks all 15/15 Phase 4 MapRegistry, Server Loot/Pity, Drop Export/Balance, Migration, and 100k Test checklist items complete.

## Recent Decisions
- **Complete Phase 4 Map Registry, Server Loot/Pity & Migration** (`decision:20261204063529-complete-phase-4-map`): Completed all 15/15 Phase 4 deliverables across 4 stacked branches (4.1 9x4 server loot/pity, 4.2 JSON/CSV export & BALANCE.md, 4.3 Town save migration & backup/rollback, 4.4 consolidated suite & 100k Monte Carlo <= 5 sigma).
- **Add telegraphed elite counters and interrupt windows** (`decision:20261201085502-add-telegraphed-elite-counters`): Elite/Boss counter pressure is telegraphed and can be interrupted by charged attacks, weapon skills, or elemental reactions; attack style distinguishes light, heavy, and skill guard interactions while syncing counter state over Co-op.
- **Allocate Gateway map instances on the server** (`decision:20261201085010-allocate-gateway-map-instances`): The Gateway assigns stable map instances with a 20-player limit and scopes presence/area chat to server, map, and instance; WebSocket protocol v2 prevents older clients from silently misrouting.
- **Gate map travel by saved discovery** (`decision:20261201084414-gate-map-travel-by`): Add optional sanitized discoveredMapIds progress and expose only visited maps for fast travel; require map entry level and activated local waypoints for waypoint destinations.
- **Add expansion boss and waypoint runtime** (`decision:20261201083446-add-expansion-boss-and`): Reuse existing boss definitions and assets for expansion encounters, save local waypoint unlocks by MapId, and combine map safety metadata with spatial Town classification to avoid globally disabling combat.

## Stale Files (Need Re-reading)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:README.md` (README.md)
- `file:preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md` (preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md)
- `file:preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md` (preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md)
- `file:preview for devs/2026-11-26-v3.0-new-items-preview.md` (preview for devs/2026-11-26-v3.0-new-items-preview.md)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:render.yaml` (render.yaml)
- `file:scripts/build_digits_font.py` (scripts/build_digits_font.py)
- `file:scripts/exportMapDrops.ts` (scripts/exportMapDrops.ts)
- `file:scripts/extract_enemy_sprites.py` (scripts/extract_enemy_sprites.py)
- `file:server/coopServer.ts` (server/coopServer.ts)
- `file:server/playerDataRepository.ts` (server/playerDataRepository.ts)
- `file:src/assets/codixel-paperdoll.json` (src/assets/codixel-paperdoll.json)
- `file:src/config/api.ts` (src/config/api.ts)
- `file:src/data/exoticItems.ts` (src/data/exoticItems.ts)
- `file:src/data/gacha.ts` (src/data/gacha.ts)
- `file:src/data/items.ts` (src/data/items.ts)
- `file:src/data/lootTables.ts` (src/data/lootTables.ts)
- `file:src/data/types.ts` (src/data/types.ts)
- `file:src/game.ts` (src/game.ts)
- `file:src/graphics/enemyAtlas.ts` (src/graphics/enemyAtlas.ts)
- `file:src/graphics/heroSprites.ts` (src/graphics/heroSprites.ts)
- `file:src/graphics/pixelCraft.ts` (src/graphics/pixelCraft.ts)
- `file:src/graphics/tileRenderer.ts` (src/graphics/tileRenderer.ts)
- `file:src/graphics/worldSprites.ts` (src/graphics/worldSprites.ts)
- `file:src/net/gameGatewayClient.ts` (src/net/gameGatewayClient.ts)
- `file:src/net/protocol.ts` (src/net/protocol.ts)
- `file:src/systems/combat.ts` (src/systems/combat.ts)
- `file:src/systems/saveSystem.ts` (src/systems/saveSystem.ts)
- `file:src/ui/HomeScreen.ts` (src/ui/HomeScreen.ts)
- `file:src/ui/pixelLogo.ts` (src/ui/pixelLogo.ts)
- `file:src/vfx/pixelfx/fx/pixtel/hex-shield.js` (src/vfx/pixelfx/fx/pixtel/hex-shield.js)
- `file:src/vfx/pixelfx/fx/pixtel/leaf-storm.js` (src/vfx/pixelfx/fx/pixtel/leaf-storm.js)
- `file:src/vfx/pixelfx/fx/pixtel/rainbow-burst.js` (src/vfx/pixelfx/fx/pixtel/rainbow-burst.js)
- `file:src/vfx/pixelfx/fx/pixtel/sonic-wave.js` (src/vfx/pixelfx/fx/pixtel/sonic-wave.js)
- `file:src/world/spawner.ts` (src/world/spawner.ts)
- `file:supabase/tests/rls.test.sql` (supabase/tests/rls.test.sql)
- `file:.agents/skills/codixel/LICENSE` (.agents/skills/codixel/LICENSE)
- `file:.agents/skills/codixel/SKILL.md` (.agents/skills/codixel/SKILL.md)
- `file:.agents/skills/codixel/core/pixel.js` (.agents/skills/codixel/core/pixel.js)
- `file:.agents/skills/pixelfx/LICENSE` (.agents/skills/pixelfx/LICENSE)
- `file:.agents/skills/pixelfx/references/AUTHORING.md` (.agents/skills/pixelfx/references/AUTHORING.md)
