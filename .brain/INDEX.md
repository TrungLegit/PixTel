# Project Brain Index
*Generated: 2026-12-09T10:42:27.397199+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile Twin-Stick PWA · Co-op Online 2–4 Người)** — Khởi hành cùng **5 Hệ Phái** với vũ khí khởi đầu đặc trưng và kỹ năng định hướng `[E]` kiểu

## Main Modules
- **src/** (304 files)
- **tests/** (49 files)
- **public/** (48 files)
- **.agents/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 150 links): Isolated Dojo render/interactables, translated Town plaques, kept 5-class Altar weapons, guarded Ctrl/Meta/Alt/Select inputs, cleared Co-op rooms on switch, added 25s revive_denied & Team Resonance parity, kept CRLF & 0 Math.hypot.
- `file:tests/featureTests.ts` (file, 109 links): Registered async Suite 60 (playerFeedbackWaveTests) reaching 148/148 passing automated suites.
- `file:src/vfx/vfxManager.ts` (file, 100 links): Replaced splice with active-count swap-and-pop pools, cached damage text stamps, batched lighter draws with fixed savedAlpha state tracking.
- `file:src/systems/combat.ts` (file, 74 links): Added Team Elemental Resonance (+8% elemental burst, +5% [Q] Overdrive, 4s ICD) on 2.5s partner hits or cross-player reactions without breaking Overdrive/DoT invariants.
- `file:DEV_LOG.md` (file, 69 links): Added PIXTEL v4.5.5 Player Feedback Wave snapshot and newest-first changelog entry above v4.5.4.
- `file:src/main.ts` (file, 55 links): Lazy-loaded HomeScreenUI, ClassSelectUI, AuthModalUI, RenameModalUI via race-guarded dynamic imports, cutting main chunk from 716.10 kB to 58.98 kB.
- `file:src/ui/HUD.ts` (file, 54 links): Added body.has-boss-bar toggling, TAG · X/Y format, class mana tinting, spaced Boss header pills, and 25s revive countdown prompt.
- `file:server/coopServer.ts` (file, 49 links): Added Co-op rejoinToken 25s ReservedCoopSeat grace window, public room list_rooms/rooms_list API, and loopback preview default CORS while preserving strict ALLOWED_ORIGINS.
- `decision:20261209104048-pixtel-v455-live-player` (decision, 48 links): Triaged and resolved all P0-P2 PC, Mobile, Admin, and 2-Device Co-op findings from live playtesting: isolated Dojo from Town props/NPCs, unlimited 5-class Altar switching, Ctrl/Select hotkey guard, Co-op rejoinToken 25s grace + Public Room Browser + Team Elemental Resonance (+8% 
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.

## Recent Decisions
- **PIXTEL v4.5.5 Live Player Playtest Fixes, Co-op Resilience & UX Overhaul** (`decision:20261209104048-pixtel-v455-live-player`): Triaged and resolved all P0-P2 PC, Mobile, Admin, and 2-Device Co-op findings from live playtesting: isolated Dojo from Town props/NPCs, unlimited 5-class Altar switching, Ctrl/Select hotkey guard, Co-op rejoinToken 25s grace + Public Room Browser + Team Elemental Resonance (+8% 
- **PIXTEL v4.5.4 Performance Optimization Swarm Wave 2** (`decision:20261209065043-pixtel-v454-performance-optimization`): Eliminated 2 circular chunks, cut main entry 716->59 kB (-91.8%), pooled combat/VFX/render slots (0 Math.hypot), cleaned up 100% WebAudio nodes, cached HUD minimap/UI DOM, and added O(1) Gateway/Guild/Trade indexes + WS backpressure + Co-op compaction (-59.5%).
- **PIXTEL v4.5.3 5-Class Custom Resource System & Per-Class Overdrive [Q]** (`decision:20261207160331-pixtel-v453-5class-custom`): Implemented bespoke class resource profiles for all 5 classes (Knight TL 120, Mage ML 140, Rogue NN 100, Tinker ĐN 120 with +40% turret regen aura, Ranger TT 110) with regenDelay, passive refunds, staminaCostPct discounts, and zero slow-walk exhaustion, plus distinct per-class Ov
- **PIXTEL v4.4.4 Real-Footage Promo Suite, README Overhaul & Multi-Platform Launch Kit (Merged with v4.5.2)** (`decision:20261207154340-pixtel-v444-realfootage-promo`): Merged 100% real-gameplay PIXTEL v4.4.4 promo suite (4 MP4s, 4 GIFs, 14 PNGs, 4 Key Art via 4P WS + Mobile ?cinema=1), Co-op overlays, OG banner, README overhaul, 6 marketing/ docs, and preview report cleanly onto v4.5.2.
- **v4.5.2 7-State Animation Overhaul merged with v4.4.8 Perf, v4.5.0 Rework, Perf Swarm & v4.5.1 Raid Bosses** (`decision:20261207153334-v452-7state-animation-overhaul`): Unified v4.5.2 7-state hero choreography (Strafe & Kite leg split, Smear Arcs, 60fps hitstop) cleanly atop v4.4.8 (cached getTintedCanvas, LRU 420, single merged lighter composite pass), v4.5.0 (skillRecastKind E2 & 5-class rework), Perf Swarm (1442a34) and v4.5.1 (4-role mobs & 

## Stale Files (Need Re-reading)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.agents/skills/codixel/LICENSE` (.agents/skills/codixel/LICENSE)
- `file:.agents/skills/codixel/SKILL.md` (.agents/skills/codixel/SKILL.md)
- `file:.agents/skills/codixel/core/pixel.js` (.agents/skills/codixel/core/pixel.js)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/LICENSE` (.agents/skills/pixelfx/LICENSE)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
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
