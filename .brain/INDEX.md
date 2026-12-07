# Project Brain Index
*Generated: 2026-12-07T16:03:42.016797+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile Twin-Stick PWA · Co-op Online 2–4 Người)** — Khởi hành cùng **5 Hệ Phái** với vũ khí khởi đầu đặc trưng và kỹ năng định hướng `[E]` kiểu

## Main Modules
- **src/** (304 files)
- **public/** (48 files)
- **tests/** (47 files)
- **.agents/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 147 links): Implemented class-specific sprint drain, regenDelay countdown, Tinker +40% near-turret ĐN regen boost, and non-exhausting sprint/regen loop.
- `file:tests/featureTests.ts` (file, 107 links): Registered Suite 58 (classResourceOverdriveTests) alongside Suite 56/57 for 146/146 suites and updated legacy resource expectations.
- `file:src/systems/combat.ts` (file, 71 links): Enforced class resource costs/refunds on Dash, Charge, [E], and [E2] without slow-walk exhaustion, implemented per-class Overdrive [Q] gain sources, and added re-entrant _skillOverdriveSuppress + skill hitStyle guard preventing LMB double-grant on all 41 weapon skills.
- `file:DEV_LOG.md` (file, 67 links): Logged PIXTEL v4.5.3 5-Class Custom Resource System & Per-Class Overdrive [Q] merged cleanly on top of v4.5.2 and Promo Media Suite.
- `file:src/main.ts` (file, 54 links): Integrated v4.5.0+ pre-game BGM unlock/tutorial dojo with opt-in ?cinema=1 mode (body.cinema-mode, tutorial suppression, window.__pixtelUi with pre-warmed lazy modals).
- `file:src/ui/HUD.ts` (file, 52 links): Merged v4.5.2 zero-mutation signature guards with v4.5.3 dynamic per-class resource bar gradient/tag/states (is-low-res, is-boosted-regen) and [E]/[E2]/[SPACE] resource cost badges & tooltips.
- `file:server/coopServer.ts` (file, 46 links): Expanded VALID_ANIM_STATES to all 7 hero animation states (including skill_e and ult_q) alongside perf swarm O(1) user map & pre-serialized broadcasts
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:index.html` (file, 37 links): Updated v4.4.4 meta/og/twitter descriptions (5 classes, 220+ items, 10 maps, 8 bosses, Co-op, Guild, Escrow) and added og:image/summary_large_image for og-banner.png.

## Recent Decisions
- **PIXTEL v4.5.3 5-Class Custom Resource System & Per-Class Overdrive [Q]** (`decision:20261207160331-pixtel-v453-5class-custom`): Implemented bespoke class resource profiles for all 5 classes (Knight TL 120, Mage ML 140, Rogue NN 100, Tinker ĐN 120 with +40% turret regen aura, Ranger TT 110) with regenDelay, passive refunds, staminaCostPct discounts, and zero slow-walk exhaustion, plus distinct per-class Ov
- **PIXTEL v4.4.4 Real-Footage Promo Suite, README Overhaul & Multi-Platform Launch Kit (Merged with v4.5.2)** (`decision:20261207154340-pixtel-v444-realfootage-promo`): Merged 100% real-gameplay PIXTEL v4.4.4 promo suite (4 MP4s, 4 GIFs, 14 PNGs, 4 Key Art via 4P WS + Mobile ?cinema=1), Co-op overlays, OG banner, README overhaul, 6 marketing/ docs, and preview report cleanly onto v4.5.2.
- **v4.5.2 7-State Animation Overhaul merged with v4.4.8 Perf, v4.5.0 Rework, Perf Swarm & v4.5.1 Raid Bosses** (`decision:20261207153334-v452-7state-animation-overhaul`): Unified v4.5.2 7-state hero choreography (Strafe & Kite leg split, Smear Arcs, 60fps hitstop) cleanly atop v4.4.8 (cached getTintedCanvas, LRU 420, single merged lighter composite pass), v4.5.0 (skillRecastKind E2 & 5-class rework), Perf Swarm (1442a34) and v4.5.1 (4-role mobs & 
- **v4.5.1 4-Role Mobs, 3-Phase Raid Bosses & High-Density Wave Render Perf** (`decision:20261207151705-v451-4role-mobs-3phase`): Differentiated regular mobs into Bruiser/Flanker/Artillery/Support + 3 Elite Affixes, standardized all 4 Raid Bosses to 100/65/30% 3-Phase with 3-color telegraphs, 3.5s Stagger Check, MMO Threat x2.5, and Phase 3 [Q] Bleach Zone cleanse, and optimized large waves with 1-pass batc
- **PIXTEL v4.5.0+ Performance Optimization Swarm** (`decision:20261207150938-pixtel-v450-performance-optimization`): Merged v4.5.0 class rework with 4-layer performance optimizations (bundle/PWA, render loop, HUD/audio, server/Edge caching).

## Stale Files (Need Re-reading)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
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
