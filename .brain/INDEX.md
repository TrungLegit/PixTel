# Project Brain Index
*Generated: 2026-12-04T07:18:40.399356+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (215 files)
- **.agents/** (38 files)
- **public/** (38 files)
- **(root)/** (19 files)
- **scripts/** (14 files)

## Central Nodes
- `file:DEV_LOG.md` (file, 41 links): Updated PIXTEL v3.9 snapshot and added verified entry for Phase A (Mailbox), Phase B (Admin Dashboard), and Phase C (Optimization, Security, BGM & QA).
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source
- `file:src/graphics/tileRenderer.ts` (file, 16 links): Selects map-specific procedural tile atlases for standalone WorldMap instances and overview colors.
- `decision:20261201071614-add-runtime-portals-over` (decision, 16 links): Implement level-gated portal interactions and map-scoped drop lookup using current biome regions, preserving the existing seamless WorldMap and coordinate-based saves until dedicated map-instance generation is safe.
- `decision:20261201010033-add-additive-solo-trials` (decision, 13 links): Keep solo challenge and cosmetic progress in an optional sanitized progression save namespace; define trial and chronicle catalogs separately, use existing world interactions and statistics, and leave item/enemy schemas unchanged.
- `decision:20261129143619-guided-quest-progression-and` (decision, 12 links): Auto-accept sequential main quests and guide players toward active objectives; use the sender's known co-op level for damage and apply level-gap and late-biome enemy scaling.
- `decision:20261201061434-persist-gateway-social-and` (decision, 11 links): Store friend/block relationships, player reports, and timed chat mutes in RLS-protected tables; expose them only through authenticated server APIs and server-authoritative Gateway filtering.
- `decision:20261125144603-selfhosted-vietnamese-pixel-ui` (decision, 9 links): Use the OFL-licensed Pixelify Sans variable font from a local npm package as the primary game-wide UI font, removing Google Fonts runtime requests to keep Vietnamese glyph rendering available offline.

## Recent Decisions
- **Implement server-authoritative Mailbox, RBAC Admin Dashboard, and Phase C QA hardening** (`decision:20261204071813-implement-serverauthoritative-mailbox-rbac`): Added PostgreSQL RLS migration + atomic claim_mailbox_reward_tx RPC, server-authoritative Mailbox with full-inventory retention and WS push notifications, isolated /admin.html GameMaster Dashboard with server-enforced Admin/Moderator RBAC and Audit Logs, per-map 16-bit BGM sequen
- **Add telegraphed elite counters and interrupt windows** (`decision:20261201085502-add-telegraphed-elite-counters`): Elite/Boss counter pressure is telegraphed and can be interrupted by charged attacks, weapon skills, or elemental reactions; attack style distinguishes light, heavy, and skill guard interactions while syncing counter state over Co-op.
- **Allocate Gateway map instances on the server** (`decision:20261201085010-allocate-gateway-map-instances`): The Gateway assigns stable map instances with a 20-player limit and scopes presence/area chat to server, map, and instance; WebSocket protocol v2 prevents older clients from silently misrouting.
- **Gate map travel by saved discovery** (`decision:20261201084414-gate-map-travel-by`): Add optional sanitized discoveredMapIds progress and expose only visited maps for fast travel; require map entry level and activated local waypoints for waypoint destinations.
- **Add expansion boss and waypoint runtime** (`decision:20261201083446-add-expansion-boss-and`): Reuse existing boss definitions and assets for expansion encounters, save local waypoint unlocks by MapId, and combine map safety metadata with spatial Town classification to avoid globally disabling combat.

## Stale Files (Need Re-reading)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.env.example` (.env.example)
- `file:README.md` (README.md)
- `file:docs/DEPLOYMENT.md` (docs/DEPLOYMENT.md)
- `file:index.html` (index.html)
- `file:server/coopServer.ts` (server/coopServer.ts)
- `file:server/playerDataRepository.ts` (server/playerDataRepository.ts)
- `file:src/audio/chiptuneSynth.ts` (src/audio/chiptuneSynth.ts)
- `file:src/game.ts` (src/game.ts)
- `file:src/main.ts` (src/main.ts)
- `file:src/net/accountClient.ts` (src/net/accountClient.ts)
- `file:src/net/gameGatewayClient.ts` (src/net/gameGatewayClient.ts)
- `file:src/net/protocol.ts` (src/net/protocol.ts)
- `file:src/systems/saveSystem.ts` (src/systems/saveSystem.ts)
- `file:src/ui/HUD.ts` (src/ui/HUD.ts)
- `file:src/ui/HomeScreen.ts` (src/ui/HomeScreen.ts)
- `file:src/vfx/vfxManager.ts` (src/vfx/vfxManager.ts)
- `file:style.css` (style.css)
- `file:supabase/tests/rls.test.sql` (supabase/tests/rls.test.sql)
- `file:tests/featureTests.ts` (tests/featureTests.ts)
- `file:vite.config.ts` (vite.config.ts)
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
- `file:.agents/skills/pixelfx/scripts/lib/png.mjs` (.agents/skills/pixelfx/scripts/lib/png.mjs)
- `file:.agents/skills/pixelfx/scripts/list.mjs` (.agents/skills/pixelfx/scripts/list.mjs)
- `file:.agents/skills/pixelfx/scripts/new.mjs` (.agents/skills/pixelfx/scripts/new.mjs)
- `file:.agents/skills/pixelfx/scripts/render.mjs` (.agents/skills/pixelfx/scripts/render.mjs)
- `file:.agents/skills/pixelfx/scripts/sheets.mjs` (.agents/skills/pixelfx/scripts/sheets.mjs)
- `file:.agents/skills/project-brain/SKILL.md` (.agents/skills/project-brain/SKILL.md)
- `file:.agents/skills/project-brain/assets/agent-block.md` (.agents/skills/project-brain/assets/agent-block.md)
- `file:.agents/skills/project-brain/assets/viewer.html` (.agents/skills/project-brain/assets/viewer.html)
- `file:.agents/skills/project-brain/scripts/brain.py` (.agents/skills/project-brain/scripts/brain.py)
- `file:.agents/skills/spritecook-animate-assets/SKILL.md` (.agents/skills/spritecook-animate-assets/SKILL.md)
