# Project Brain Index
*Generated: 2026-12-09T06:51:42.609118+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile Twin-Stick PWA · Co-op Online 2–4 Người)** — Khởi hành cùng **5 Hệ Phái** với vũ khí khởi đầu đặc trưng và kỹ năng định hướng `[E]` kiểu

## Main Modules
- **src/** (304 files)
- **public/** (48 files)
- **tests/** (48 files)
- **.agents/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 149 links): Pooled _render DrawQueueSlots, cached ENEMY_LV_TAG_CACHE & map NPCs, batched lighter passes via vfx.lightCollector, eliminated 50 Math.hypot, kept CRLF & exact homeX rounding.
- `file:tests/featureTests.ts` (file, 108 links): Registered async Suite 59 (perfWave2Tests) reaching 147/147 passing automated suites.
- `file:src/vfx/vfxManager.ts` (file, 100 links): Replaced splice with active-count swap-and-pop pools, cached damage text stamps, batched lighter draws with fixed savedAlpha state tracking.
- `file:src/systems/combat.ts` (file, 73 links): Replaced 107 Math.hypot with AABB+distSq, pooled Set/enemy snapshots and scratch buffers, swap-and-popped removals, preserving v4.5.3 Overdrive parity.
- `file:DEV_LOG.md` (file, 68 links): Logged PIXTEL v4.5.4 Performance Optimization Swarm Wave 2 snapshot and detailed 5-layer changelog entry.
- `file:src/main.ts` (file, 55 links): Lazy-loaded HomeScreenUI, ClassSelectUI, AuthModalUI, RenameModalUI via race-guarded dynamic imports, cutting main chunk from 716.10 kB to 58.98 kB.
- `file:src/ui/HUD.ts` (file, 53 links): Cached static minimap layer onto offscreen canvas (-35.6% fillRect, -71.4% save/restore), cached skill tooltip layout, and reused scratch collections.
- `file:server/coopServer.ts` (file, 48 links): Added 6 O(1) Gateway peer indexes, >128 KB WS backpressure drop for non-critical relays, precompiled banned word matchers, and bounded session/chat sweeps.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.

## Recent Decisions
- **PIXTEL v4.5.4 Performance Optimization Swarm Wave 2** (`decision:20261209065043-pixtel-v454-performance-optimization`): Eliminated 2 circular chunks, cut main entry 716->59 kB (-91.8%), pooled combat/VFX/render slots (0 Math.hypot), cleaned up 100% WebAudio nodes, cached HUD minimap/UI DOM, and added O(1) Gateway/Guild/Trade indexes + WS backpressure + Co-op compaction (-59.5%).
- **PIXTEL v4.5.3 5-Class Custom Resource System & Per-Class Overdrive [Q]** (`decision:20261207160331-pixtel-v453-5class-custom`): Implemented bespoke class resource profiles for all 5 classes (Knight TL 120, Mage ML 140, Rogue NN 100, Tinker ĐN 120 with +40% turret regen aura, Ranger TT 110) with regenDelay, passive refunds, staminaCostPct discounts, and zero slow-walk exhaustion, plus distinct per-class Ov
- **PIXTEL v4.4.4 Real-Footage Promo Suite, README Overhaul & Multi-Platform Launch Kit (Merged with v4.5.2)** (`decision:20261207154340-pixtel-v444-realfootage-promo`): Merged 100% real-gameplay PIXTEL v4.4.4 promo suite (4 MP4s, 4 GIFs, 14 PNGs, 4 Key Art via 4P WS + Mobile ?cinema=1), Co-op overlays, OG banner, README overhaul, 6 marketing/ docs, and preview report cleanly onto v4.5.2.
- **v4.5.2 7-State Animation Overhaul merged with v4.4.8 Perf, v4.5.0 Rework, Perf Swarm & v4.5.1 Raid Bosses** (`decision:20261207153334-v452-7state-animation-overhaul`): Unified v4.5.2 7-state hero choreography (Strafe & Kite leg split, Smear Arcs, 60fps hitstop) cleanly atop v4.4.8 (cached getTintedCanvas, LRU 420, single merged lighter composite pass), v4.5.0 (skillRecastKind E2 & 5-class rework), Perf Swarm (1442a34) and v4.5.1 (4-role mobs & 
- **v4.5.1 4-Role Mobs, 3-Phase Raid Bosses & High-Density Wave Render Perf** (`decision:20261207151705-v451-4role-mobs-3phase`): Differentiated regular mobs into Bruiser/Flanker/Artillery/Support + 3 Elite Affixes, standardized all 4 Raid Bosses to 100/65/30% 3-Phase with 3-color telegraphs, 3.5s Stagger Check, MMO Threat x2.5, and Phase 3 [Q] Bleach Zone cleanse, and optimized large waves with 1-pass batc

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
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
