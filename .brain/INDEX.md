# Project Brain Index
*Generated: 2026-12-09T10:56:51.740456+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile Twin-Stick PWA · Co-op Online 2–4 Người)** — Khởi hành cùng **5 Hệ Phái** với vũ khí khởi đầu đặc trưng và kỹ năng định hướng `[E]` kiểu

## Main Modules
- **src/** (305 files)
- **tests/** (51 files)
- **public/** (48 files)
- **.agents/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 151 links): Isolated Dojo render/interactables, translated Town plaques, kept 5-class Altar weapons, guarded Ctrl/Meta/Alt/Select inputs, cleared Co-op rooms on switch, added 25s revive_denied & Team Resonance parity, kept CRLF & 0 Math.hypot.
- `file:src/vfx/vfxManager.ts` (file, 113 links): Replaced splice with active-count swap-and-pop pools, cached damage text stamps, batched lighter draws with fixed savedAlpha state tracking.
- `file:tests/featureTests.ts` (file, 112 links): Registered Suite 60 (Grand Armory), Suite 61 (Non-Circular PixelFX VFX), and Suite 62 (Player Feedback Wave) reaching 150/150 passing automated suites.
- `file:src/systems/combat.ts` (file, 74 links): Added Team Elemental Resonance (+8% elemental burst, +5% [Q] Overdrive, 4s ICD) on 2.5s partner hits or cross-player reactions without breaking Overdrive/DoT invariants.
- `file:DEV_LOG.md` (file, 72 links): Merged PIXTEL v4.6.2 (Player Feedback Wave, Suite 62, 150/150 PASS) newest-first above v4.6.1 Non-Circular PixelFX and v4.6.0 Grand Armory.
- `file:src/main.ts` (file, 55 links): Lazy-loaded HomeScreenUI, ClassSelectUI, AuthModalUI, RenameModalUI via race-guarded dynamic imports, cutting main chunk from 716.10 kB to 58.98 kB.
- `file:src/ui/HUD.ts` (file, 54 links): Added body.has-boss-bar toggling, TAG · X/Y format, class mana tinting, spaced Boss header pills, and 25s revive countdown prompt.
- `decision:20261209105613-pixtel-v462-live-player` (decision, 54 links): Merged Player Feedback Wave (Dojo isolation, 5x Class Altar, Ctrl/Select guard, Co-op rejoinToken 25s grace + Public Browser + Team Resonance, dynamic ?api=/?ws=, zero-overlap PC/Mobile/Admin HUD) cleanly onto v4.6.1 + v4.6.0 (420 items) as Suite 62 (150/150 PASS).
- `file:server/coopServer.ts` (file, 50 links): Added Co-op rejoinToken 25s ReservedCoopSeat grace window, public room list_rooms/rooms_list API, and loopback preview default CORS while preserving strict ALLOWED_ORIGINS.
- `file:src/data/items.ts` (file, 45 links): Appended GRAND_ARMORY_MERCHANT_IDS (curated T1-T3 stock across all 5 classes) to MERCHANT_STOCK.

## Recent Decisions
- **PIXTEL v4.6.2 Live Player Playtest Fixes Merged with v4.6.1** (`decision:20261209105613-pixtel-v462-live-player`): Merged Player Feedback Wave (Dojo isolation, 5x Class Altar, Ctrl/Select guard, Co-op rejoinToken 25s grace + Public Browser + Team Resonance, dynamic ?api=/?ws=, zero-overlap PC/Mobile/Admin HUD) cleanly onto v4.6.1 + v4.6.0 (420 items) as Suite 62 (150/150 PASS).
- **PIXTEL v4.6.1 — Non-Circular PixelFX VFX Overhaul (12 Sculptural Silhouettes, Zero Concentric Rings)** (`decision:20261209083131-pixtel-v461-noncircular`): Replaced circular ring primitives (p.ring/p.glowRing) across 12 PixTel pixelfx VFX modules with distinct sculptural pixel silhouettes verified < 2ms/frame via pixelfx/scripts/check.mjs and guarded by Suite 61 (149/149 PASS) merged atop v4.6.0 Grand Armory.
- **Grand Armory Leaf Chunk & Compact Blueprint Architecture (v4.6.0)** (`decision:20261209081446-grand-armory-leaf-chunk`): Built 200 new equipment items via compact typed blueprints in src/data/grandArmory.ts + rangerPresets.ts inside a pure acyclic Vite leaf chunk (game-armory, 98.24 kB) so game-data stays under 500 kB with 0 circular chunks, while distributing 100% of T2-T5 drops into 12 Mini-Bosse
- **PIXTEL v4.5.4 Performance Optimization Swarm Wave 2** (`decision:20261209065043-pixtel-v454-performance-optimization`): Eliminated 2 circular chunks, cut main entry 716->59 kB (-91.8%), pooled combat/VFX/render slots (0 Math.hypot), cleaned up 100% WebAudio nodes, cached HUD minimap/UI DOM, and added O(1) Gateway/Guild/Trade indexes + WS backpressure + Co-op compaction (-59.5%).
- **PIXTEL v4.5.3 5-Class Custom Resource System & Per-Class Overdrive [Q]** (`decision:20261207160331-pixtel-v453-5class-custom`): Implemented bespoke class resource profiles for all 5 classes (Knight TL 120, Mage ML 140, Rogue NN 100, Tinker ĐN 120 with +40% turret regen aura, Ranger TT 110) with regenDelay, passive refunds, staminaCostPct discounts, and zero slow-walk exhaustion, plus distinct per-class Ov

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
- `file:.agents/skills/spritecook-polish-sprites/scripts/test_compare_alpha.py` (.agents/skills/spritecook-polish-sprites/scripts/test_compare_alpha.py)
