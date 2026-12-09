# Project Brain Index
*Generated: 2026-12-09T08:13:04.685382+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (304 files)
- **public/** (47 files)
- **tests/** (47 files)
- **.agents/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 146 links): Integrated Strafe & Kite strafeDir computation, +25% sprint walk cadence & trail particles, Bit Rogue turnFlash & glitch dots, Ranger 1.3x Hunt anim cadence, Co-op animFreezeTime, Ult Q backdrop flash & dual shake echo with v4.4.8/v4.5.0/v4.5.1 systems
- `file:tests/featureTests.ts` (file, 108 links): Registered Suite 58 (v4.5.3 Non-Circular PixelFX VFX Overhaul) bringing total automated feature suites to 146.
- `file:src/systems/combat.ts` (file, 68 links): Merged v4.5.0 5-class rework & v4.5.1 4-role mobs/3-phase Raid Bosses with v4.5.2 7-state animation triggers, Ranger E 2-arrow tumble, 60fps hitstop (40-45ms N3, 68ms Guard Break / 75ms Stagger Break & 68ms Q) & Knight Q dual shake echo
- `file:DEV_LOG.md` (file, 67 links): Updated current stage snapshot and prepended PIXTEL v4.5.3 Non-Circular PixelFX VFX Overhaul log entry (12 sculptural VFX silhouettes, Suite 58 146/146 PASS).
- `file:server/coopServer.ts` (file, 46 links): Expanded VALID_ANIM_STATES to all 7 hero animation states (including skill_e and ult_q) alongside perf swarm O(1) user map & pre-serialized broadcasts
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/graphics/pixelfxHeroModels.ts` (file, 34 links): v4.5.2 7-state hero animation core (idle/run/attack/charge/dash/skill_e/ult_q), Strafe & Kite applyStrafeLegs split, ANIM_TIMING_TABLE, 8-phase poses, 2-frame Smear Arcs & class pixel overlays merged into single v4.4.8 lighter pass with cached dash/glitch tints and LRU 420
- `file:src/world/entities.ts` (file, 28 links): Added 7-state animation telemetry fields (attackAnimState, activeComboStep, attackAnimElement, skillRecastAnim, strafeDir, turnFlashTime, animFreezeTime, ultFlashTime, ultShakeEchoTime) alongside v4.5.0/v4.5.1 states
- `decision:20261207130254-pixtel-v443-elemental-arsenal` (decision, 26 links): Added 26 multi-element Lv.4-24 equipment items across all 5 classes and 9 elements, innate weapon elements (+0), 15 ItemEffectSystem combat passives, 2 3-piece sets (set_tempest_tide, set_frost_void), 26 Codixel 24x24 icons, and wired all orphaned Ranger T2-T5 drops, shops, gacha

## Recent Decisions
- **PIXTEL v4.5.3 — Non-Circular PixelFX VFX Overhaul (12 Sculptural Silhouettes, Zero Concentric Rings)** (`decision:20261209080958-pixtel-v453-noncircular`): Replaced circular ring primitives (p.ring/p.glowRing) across 12 PixTel pixelfx VFX modules (Batch 1 Items: tempest_astrolabe, chrono_disruptor, crimson_ward; Batch 1 Mobs: chrono_arbiter, amber_crucible, zephyr_moth, prism_arachnid; Core Combat: ember-nova, chroma-vortex, sonic-w
- **v4.5.2 7-State Animation Overhaul merged with v4.4.8 Perf, v4.5.0 Rework, Perf Swarm & v4.5.1 Raid Bosses** (`decision:20261207153334-v452-7state-animation-overhaul`): Unified v4.5.2 7-state hero choreography (Strafe & Kite leg split, Smear Arcs, 60fps hitstop) cleanly atop v4.4.8 (cached getTintedCanvas, LRU 420, single merged lighter composite pass), v4.5.0 (skillRecastKind E2 & 5-class rework), Perf Swarm (1442a34) and v4.5.1 (4-role mobs & 
- **v4.5.1 4-Role Mobs, 3-Phase Raid Bosses & High-Density Wave Render Perf** (`decision:20261207151705-v451-4role-mobs-3phase`): Differentiated regular mobs into Bruiser/Flanker/Artillery/Support + 3 Elite Affixes, standardized all 4 Raid Bosses to 100/65/30% 3-Phase with 3-color telegraphs, 3.5s Stagger Check, MMO Threat x2.5, and Phase 3 [Q] Bleach Zone cleanse, and optimized large waves with 1-pass batc
- **PIXTEL v4.5.0+ Performance Optimization Swarm** (`decision:20261207150938-pixtel-v450-performance-optimization`): Merged v4.5.0 class rework with 4-layer performance optimizations (bundle/PWA, render loop, HUD/audio, server/Edge caching).
- **PIXTEL v4.5.0 MMORPG Power Budget, Per-Level statGrowth & MOBA x MMORPG 5-Class Rework** (`decision:20261207144259-pixtel-v450-mmorpg-power`): Rebalanced all 5 classes baseStats and uiBars to MMORPG Power Budget, added per-level statGrowth in recalculatePlayerStats, added sub-frame FPS remainder carryover in scheduleNextAttackTime, reworked all 5 class Passives + 20 MOBA x MMORPG skills (Recast E2, Shield Wall, Gravity 

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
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
