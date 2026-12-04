# Project Brain Index
*Generated: 2026-12-04T06:35:49.359080+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (212 files)
- **.agents/** (38 files)
- **public/** (38 files)
- **(root)/** (18 files)
- **scripts/** (14 files)

## Central Nodes
- `file:src/game.ts` (file, 113 links): Replace fillRect portal loop with drawPa1Portal and interact focus reticles
- `file:tests/featureTests.ts` (file, 73 links): Add Suite 20e verifying all 9 destination portals in locked, open, and hover states
- `file:DEV_LOG.md` (file, 41 links): Record PR 4 gfx/04-portals implementation, tests, and bundle delta
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:style.css` (file, 28 links): Add layout and pixel-art styling for .npc-portrait-cv in DialogueModal
- `file:src/world/entities.ts` (file, 27 links): Add openedAt timestamp on ChestEntity for 2-frame opening transition
- `file:src/graphics/pixelSprites.ts` (file, 26 links): Delegate arena totem atlas sprites to buildPa1LegacyTotemSprites
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `file:server/coopServer.ts` (file, 22 links): Allows REST CORS methods, enforces allowedOrigins in WebSocket verifyClient, and allocates map-scoped Gateway instances.
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source

## Recent Decisions
- **PR 4 PA1 Biome Portal Archways** (`decision:20261204063548-pr-4-pa1-biome`): Replaced 14x8 fillRect portals with 36x42 carved rune arches sharing WAYPOINT_THEMES stone palettes, 4-frame swirling dimensional vortices, red seal chains when level-locked, and ASCII-safe mini hover plaques.
- **PR 3 PA1 9-Theme Waypoints & Elemental Totems** (`decision:20261204063235-pr-3-pa1-9theme`): Gave all 9 MapIds distinct waypoint stone palettes/motifs with dormant, healing hover, and 4-frame levitating crystal + respawn crown states, plus 9 sculpted elemental Arena Totems.
- **PR 2 PA1 6-Rarity Chests & Altars** (`decision:20261204062730-pr-2-pa1-6rarity`): Separated 6 Rarity camp/boss chests by material palette + ornament silhouettes, added 0.28s 2-frame opening burst via ChestEntity.openedAt, and sculpted Stash/Gacha Altars.
- **PR 1 PA1 NPC & Summon Architecture** (`decision:20261204061802-pr-1-pa1-npc`): Implemented PA 1 2.5D Posed & Sculpted NPCs (40x40 idle/talk/rim), 68x68 portraits, rigScale 0.95 Cutscene Elian, and 24x24 Turret / 20x16 Drone with full Node headless mock compatibility.
- **Gate batch graphics overhaul on 3-option style preview** (`decision:20261204060315-gate-batch-graphics-overhaul`): Complete non-invasive world object/NPC audit, baseline screenshots, ART_STYLE.md, CREDITS.md, and 3 visual style prototypes before modifying src/ across 5 per-group PRs.

## Stale Files (Need Re-reading)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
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
- `file:.agents/skills/spritecook-build-ui-kits/agents/openai.yaml` (.agents/skills/spritecook-build-ui-kits/agents/openai.yaml)
- `file:.agents/skills/spritecook-generate-sprites/SKILL.md` (.agents/skills/spritecook-generate-sprites/SKILL.md)
- `file:.agents/skills/spritecook-generate-sprites/references/character-workflows.md` (.agents/skills/spritecook-generate-sprites/references/character-workflows.md)
- `file:.agents/skills/spritecook-generate-tilesets/SKILL.md` (.agents/skills/spritecook-generate-tilesets/SKILL.md)
- `file:.agents/skills/spritecook-polish-sprites/.gitignore` (.agents/skills/spritecook-polish-sprites/.gitignore)
- `file:.agents/skills/spritecook-polish-sprites/SKILL.md` (.agents/skills/spritecook-polish-sprites/SKILL.md)
- `file:.agents/skills/spritecook-polish-sprites/scripts/compare_alpha.py` (.agents/skills/spritecook-polish-sprites/scripts/compare_alpha.py)
- `file:.agents/skills/spritecook-polish-sprites/scripts/test_compare_alpha.py` (.agents/skills/spritecook-polish-sprites/scripts/test_compare_alpha.py)
- `file:.agents/skills/spritecook-upload-assets/SKILL.md` (.agents/skills/spritecook-upload-assets/SKILL.md)
- `file:.agents/skills/spritecook-use-assets-in-godot/SKILL.md` (.agents/skills/spritecook-use-assets-in-godot/SKILL.md)
- `file:.agents/skills/spritecook-use-assets-in-godot/agents/openai.yaml` (.agents/skills/spritecook-use-assets-in-godot/agents/openai.yaml)
- `file:.agents/skills/spritecook-use-dual-grid-tilesets/SKILL.md` (.agents/skills/spritecook-use-dual-grid-tilesets/SKILL.md)
- `file:.agents/skills/spritecook-use-presets/SKILL.md` (.agents/skills/spritecook-use-presets/SKILL.md)
- `file:.agents/skills/spritecook-workflow-essentials/LICENSE` (.agents/skills/spritecook-workflow-essentials/LICENSE)
- `file:.agents/skills/spritecook-workflow-essentials/SKILL.md` (.agents/skills/spritecook-workflow-essentials/SKILL.md)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.env.example` (.env.example)
- `file:.github/copilot-instructions.md` (.github/copilot-instructions.md)
