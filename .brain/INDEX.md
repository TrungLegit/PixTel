# Project Brain Index
*Generated: 2026-12-04T07:53:08.632439+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (208 files)
- **.agents/** (38 files)
- **public/** (38 files)
- **(root)/** (19 files)
- **scripts/** (15 files)

## Central Nodes
- `file:src/game.ts` (file, 112 links): Separates lastSentGatewaySig/lastSentCoopSig with 1Hz idle keepalive, adds velocity-assisted interpolation, extracts getRenderablePeers cross-map/Co-op+Gateway dedup, handles gateway_correction/combat/loot grants and syncs Gateway on loadSavedGame.
- `file:tests/featureTests.ts` (file, 72 links): Runs all 34 automated feature suites including Auth E2E (Suite 33) and Multiplayer E2E (Suite 34).
- `file:src/systems/combat.ts` (file, 55 links): Emits server-authoritative gateway_combat_intent strikes for Gateway gameplay.
- `file:DEV_LOG.md` (file, 41 links): Logs PR 1 and PR 2 completion with full bug/root-cause/fix matrix and verified build/test/simulation outputs.
- `decision:20261201053853-use-supabase-auth-and` (decision, 39 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:server/coopServer.ts` (file, 35 links): Adds WS ping/pong heartbeat ghost cleanup, rejoin_room grace window, 31 attackKind sync, party-aware map instances, 640/700px AOI hysteresis, anti-cheat/loot authority, guest relay spoof rejection and chat anti-spam.
- `file:style.css` (file, 28 links): Styles password recovery box and session_expired save sync indicator.
- `file:src/systems/saveSystem.ts` (file, 28 links): Adds promoteGuestToAccount progress migration and session_expired state halting 401/409 retry storms.
- `file:src/ui/HomeScreen.ts` (file, 27 links): Wires Gateway combat/loot updates cleanly and refreshes UI notices without touching private UI fields.
- `file:index.html` (file, 24 links): Adds Forgot Password, Resend Confirmation, and Password Recovery form controls to Home screen.

## Recent Decisions
- **Enforce server authority, AOI hysteresis and WS rejoin_room for Multiplayer** (`decision:20261204075259-enforce-server-authority-aoi`): Server coopServer delegates combat damage and atomic owner-bound loot grants to worldAuthority and validates map walkability/speed/packet caps in antiCheat with gateway_correction rubber-banding. Presence uses 640/700px AOI hysteresis and 1Hz idle keepalive, while Co-op rooms iss
- **Enforce single active gateway and save lease via X-Session-Lease** (`decision:20261204072302-enforce-single-active-gateway`): Login and session claim issue a server-tracked leaseId that kicks prior Gateway sockets with session_kicked and fences old tabs from overwriting /api/save with 409 SESSION_SUPERSEDED, while leaving direct API test callers without claimed leases compatible.
- **Add telegraphed elite counters and interrupt windows** (`decision:20261201085502-add-telegraphed-elite-counters`): Elite/Boss counter pressure is telegraphed and can be interrupted by charged attacks, weapon skills, or elemental reactions; attack style distinguishes light, heavy, and skill guard interactions while syncing counter state over Co-op.
- **Allocate Gateway map instances on the server** (`decision:20261201085010-allocate-gateway-map-instances`): The Gateway assigns stable map instances with a 20-player limit and scopes presence/area chat to server, map, and instance; WebSocket protocol v2 prevents older clients from silently misrouting.
- **Gate map travel by saved discovery** (`decision:20261201084414-gate-map-travel-by`): Add optional sanitized discoveredMapIds progress and expose only visited maps for fast travel; require map entry level and activated local waypoints for waypoint destinations.

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
- `file:README.md` (README.md)
- `file:preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md` (preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md)
- `file:preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md` (preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md)
- `file:preview for devs/2026-11-26-v3.0-new-items-preview.md` (preview for devs/2026-11-26-v3.0-new-items-preview.md)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:render.yaml` (render.yaml)
- `file:scripts/build_digits_font.py` (scripts/build_digits_font.py)
- `file:scripts/extract_enemy_sprites.py` (scripts/extract_enemy_sprites.py)
- `file:src/assets/codixel-paperdoll.json` (src/assets/codixel-paperdoll.json)
- `file:src/data/exoticItems.ts` (src/data/exoticItems.ts)
- `file:src/data/gacha.ts` (src/data/gacha.ts)
- `file:src/graphics/enemyAtlas.ts` (src/graphics/enemyAtlas.ts)
- `file:src/graphics/heroSprites.ts` (src/graphics/heroSprites.ts)
- `file:src/graphics/pixelCraft.ts` (src/graphics/pixelCraft.ts)
- `file:src/graphics/tileRenderer.ts` (src/graphics/tileRenderer.ts)
- `file:src/graphics/worldSprites.ts` (src/graphics/worldSprites.ts)
- `file:src/ui/pixelLogo.ts` (src/ui/pixelLogo.ts)
- `file:src/vfx/pixelfx/fx/pixtel/hex-shield.js` (src/vfx/pixelfx/fx/pixtel/hex-shield.js)
- `file:src/vfx/pixelfx/fx/pixtel/leaf-storm.js` (src/vfx/pixelfx/fx/pixtel/leaf-storm.js)
- `file:src/vfx/pixelfx/fx/pixtel/rainbow-burst.js` (src/vfx/pixelfx/fx/pixtel/rainbow-burst.js)
- `file:src/vfx/pixelfx/fx/pixtel/sonic-wave.js` (src/vfx/pixelfx/fx/pixtel/sonic-wave.js)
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
- `file:.agents/skills/spritecook-build-ui-kits/SKILL.md` (.agents/skills/spritecook-build-ui-kits/SKILL.md)
