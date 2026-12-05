# Project Brain Index
*Generated: 2026-12-05T08:36:45.522815+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (264 files)
- **public/** (43 files)
- **.agents/** (38 files)
- **docs/** (32 files)
- **tests/** (31 files)

## Central Nodes
- `file:tests/featureTests.ts` (file, 97 links): Verifies all 220 natural random hero names, legitimate Vietnamese diacritic words, and 180-roll Fisher-Yates non-repetition in Suite 19.
- `file:DEV_LOG.md` (file, 50 links): Added PIXTEL v4.0.2+ entry by chu0n6-iot for the 220-name natural random IGN pool, Fisher-Yates deck, and 24-char cap.
- `file:server/coopServer.ts` (file, 43 links): Uses MAX_PLAYER_NAME_LENGTH (24) when trimming Co-op create_room and join_room peer names.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `file:src/ui/HUD.ts` (file, 40 links): Added delegated click listener and incremental DOM updates on partyBoxEl so teleport clicks persist.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/ui/HomeScreen.ts` (file, 32 links): Wires RandomHeroNameRoller onto #btn-home-random-name with clean 'Đã chọn danh hiệu: ★ ...' hint copy and 24-char support.
- `file:style.css` (file, 30 links): Lowered .mobile-rotate-banner z-index to 18 below modals and active HUD elements.
- `file:index.html` (file, 29 links): Sets #home-name-input maxlength to 24 with clean natural placeholder and hint copy.
- `file:src/systems/saveSystem.ts` (file, 28 links): Uses MAX_PLAYER_NAME_LENGTH (24) when promoting Guest progress to an Account save.

## Recent Decisions
- **Natural 220-Name Gamer IGN Pool & Vietnamese Diacritic Token Allowlist** (`decision:20261205083423-natural-220name-gamer-ign`): Replaced formulaic '[RPG Title] + [Object]' combinations and verbose hint quips with 220 natural, deadpan Vietnamese & international lobby IGNs shuffled via a Fisher-Yates deck (RandomHeroNameRoller), kept clean 'Đã chọn danh hiệu: ★ ...' hint copy, and exempted legitimate tone-m
- **Unhinged Random Hero Name Generator (1,800+ Names & 24-Char Cap)** (`decision:20261205081523-unhinged-random-hero-name`): Replaced the sequential 12-item RANDOM_HERO_NAMES cycle with RandomHeroNameRoller combining 187 handcrafted unhinged Vietnamese/gamer/lore names across 9 categories plus 1,648 procedural combinations (1,830+ total unique names), raised MAX_PLAYER_NAME_LENGTH from 16 to 24 across 
- **PIXTEL v4.0.2 Multi-Device Co-op & Wave 4 HUD Stabilization** (`decision:20261205073114-pixtel-v402-multidevice-coop`): Integrated v4.0.1 upstream fixes with runtime API_BASE override for all clients, backend AccountClient fallback, expansion camp arena exclusion, BGM label alignment, partyBoxEl click delegation, and zero-overlap Wave 4 responsive HUD across 1280x720, 844x390, 667x375, and 390x844
- **Difficulty Overhaul, 4-Class Burst Smoothing & 4P Co-op Scaling** (`decision:20261205023617-difficulty-overhaul-4class-burst`): Boosted mid/late mob and boss stats/cadence, added Host-authoritative Co-op scaling (3.70x HP / 1.60x ATK in 4P) plus Guest local threat attacks, tiered Boss single-hit caps, and smoothed Knight/Mage AoE while preserving Lv1 town fairness.
- **Port Camera Zoom & Auto-Resolution cleanly onto origin/main** (`decision:20261205015832-port-camera-zoom`): Branched feat/camera-zoom-auto-res from origin/main (110ddc7) and ported only Camera Zoom, Auto-Resolution profiles, Pause Live Preview UI, minimap FOV box, and Suite 38 tests with zero multiplayer/combat/server edits.

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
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
