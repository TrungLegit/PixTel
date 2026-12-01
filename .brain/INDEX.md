# Project Brain Index
*Generated: 2026-12-01T08:51:26.262862+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (206 files)
- **.agents/** (38 files)
- **public/** (38 files)
- **(root)/** (18 files)
- **scripts/** (14 files)

## Central Nodes
- `file:src/game.ts` (file, 109 links): Publishes the current MapId rather than biome ID and refreshes visible public players on Gateway instance transitions.
- `file:src/data/types.ts` (file, 73 links): Persists the validated list of discovered MapIds in backward-compatible saves.
- `file:tests/featureTests.ts` (file, 70 links): Tests map expansion selection, 20-player instance caps, automatic splitting, and cross-instance presence/chat isolation.
- `file:src/systems/combat.ts` (file, 53 links): Applies safe-zone protection to damage and enemy target selection.
- `decision:20261201053853-use-supabase-auth-and` (decision, 37 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:DEV_LOG.md` (file, 36 links): Logs Gateway map-instance completion and updates the current Phase 4 status and handoff.
- `file:src/main.ts` (file, 34 links): Refresh chat visibility and connection status whenever gameplay HUD state updates.
- `file:style.css` (file, 28 links): Adds touch-sized map travel buttons and responsive map canvas dimensions.
- `file:src/systems/saveSystem.ts` (file, 26 links): Sanitizes discovered MapIds against the canonical map catalog.
- `file:index.html` (file, 24 links): Renames the map modal catalog section and updates marker legend labels.

## Recent Decisions
- **Allocate Gateway map instances on the server** (`decision:20261201085010-allocate-gateway-map-instances`): The Gateway assigns stable map instances with a 20-player limit and scopes presence/area chat to server, map, and instance; WebSocket protocol v2 prevents older clients from silently misrouting.
- **Gate map travel by saved discovery** (`decision:20261201084414-gate-map-travel-by`): Add optional sanitized discoveredMapIds progress and expose only visited maps for fast travel; require map entry level and activated local waypoints for waypoint destinations.
- **Add expansion boss and waypoint runtime** (`decision:20261201083446-add-expansion-boss-and`): Reuse existing boss definitions and assets for expansion encounters, save local waypoint unlocks by MapId, and combine map safety metadata with spatial Town classification to avoid globally disabling combat.
- **Enable solo expansion map travel** (`decision:20261201082719-enable-solo-expansion-map`): Load expansion maps as isolated solo worlds with local mobs/resources/chests and keep Gateway access closed until map instances are supported.
- **Persist map IDs additively** (`decision:20261201080553-persist-map-ids-additively`): Use an optional validated MapId field without bumping the save version; migrate V2 to Town and infer absent V3 map IDs from existing coordinates.

## Stale Files (Need Re-reading)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.env` (.env)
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
- `file:.github/copilot-instructions.md` (.github/copilot-instructions.md)
- `file:AGENTS.md` (AGENTS.md)
- `file:CLAUDE.md` (CLAUDE.md)
- `file:GEMINI.md` (GEMINI.md)
- `file:LICENSE` (LICENSE)
- `file:docs/ITEM_VISUAL_REPORT.md` (docs/ITEM_VISUAL_REPORT.md)
- `file:preview for devs/2026-11-26-v3.1-core16-items-inventory-ui-preview.md` (preview for devs/2026-11-26-v3.1-core16-items-inventory-ui-preview.md)
- `file:preview for devs/2026-11-26-v3.1.1-pixelfx-hd-graphics-overhaul.md` (preview for devs/2026-11-26-v3.1.1-pixelfx-hd-graphics-overhaul.md)
