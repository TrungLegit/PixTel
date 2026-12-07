# Project Brain Index
*Generated: 2026-12-07T15:24:20.347346+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (304 files)
- **public/** (47 files)
- **tests/** (45 files)
- **.agents/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 145 links): Renders 3-color progressive-fill ground telegraphs, batches all visible enemy ground shadows in 1 pass with Elite affix rings, soul_link tethers, Boss Stagger Check golden ring/bar, >25 mob light LOD, and passes classId on coopTargets.
- `file:tests/featureTests.ts` (file, 105 links): Registered Suite 56 (runMobRolesAndRaidBossTests) alongside v4.5.0 Suite 55 for 144/144 automated test suites.
- `file:src/systems/combat.ts` (file, 67 links): Implements 4-role tactical AI, Elite Affixes, standardized 3-Phase Raid Bosses (100->65->30%) with 3.5s Stagger Check, 2-hit combos, Phase 3 expanding Bleach Zones + [Q] cleanse, unblockable shield-pierce, MMO Threat x2.5 + hard taunt, Boss knockback immunity, and Co-op anti-one-
- `file:DEV_LOG.md` (file, 64 links): Updated project stage snapshot and prepended PIXTEL v4.5.1 dev log entry on top of v4.5.0+ perf swarm.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/world/entities.ts` (file, 28 links): Adds optional tactical role, Elite affix, MMO Threat, Stagger Check, Boss combo, and telegraph metadata fields to EnemyEntity and HazardEntity.
- `decision:20261207130254-pixtel-v443-elemental-arsenal` (decision, 26 links): Added 26 multi-element Lv.4-24 equipment items across all 5 classes and 9 elements, innate weapon elements (+0), 15 ItemEffectSystem combat passives, 2 3-piece sets (set_tempest_tide, set_frost_void), 26 Codixel 24x24 icons, and wired all orphaned Ranger T2-T5 drops, shops, gacha
- `decision:20261206124241-pixtel-v440-character-profile` (decision, 24 links): Upgraded unified HeroProfileModal (#modal-hero-profile, [C]) into a 4-tab Calling Card & FX Studio + Co-op Teammate Inspector (preserving Rename Pencil, Guild card & 4-slot gear), added 16 pixel avatars, #Tagname, About Me, 8 animated Co-op overhead nameplate FX, 9 running ribbon
- `decision:20261205080004-onboarding-16bit-architecture` (decision, 24 links): Implemented Onboarding behind ONBOARDING_ENABLED flag (?onboarding=0 fallback), with shared validators decoupled from src/data chunks (nameBank & servers free of cross-chunk runtime imports), scrypt/PBKDF2 dual Local/Remote AuthApi, Save V2->V3 character locking + corrupt backup 

## Recent Decisions
- **v4.5.1 4-Role Mobs, 3-Phase Raid Bosses & High-Density Wave Render Perf** (`decision:20261207151705-v451-4role-mobs-3phase`): Differentiated regular mobs into Bruiser/Flanker/Artillery/Support + 3 Elite Affixes, standardized all 4 Raid Bosses to 100/65/30% 3-Phase with 3-color telegraphs, 3.5s Stagger Check, MMO Threat x2.5, and Phase 3 [Q] Bleach Zone cleanse, and optimized large waves with 1-pass batc
- **PIXTEL v4.5.0+ Performance Optimization Swarm** (`decision:20261207150938-pixtel-v450-performance-optimization`): Merged v4.5.0 class rework with 4-layer performance optimizations (bundle/PWA, render loop, HUD/audio, server/Edge caching).
- **PIXTEL v4.5.0 MMORPG Power Budget, Per-Level statGrowth & MOBA x MMORPG 5-Class Rework** (`decision:20261207144259-pixtel-v450-mmorpg-power`): Rebalanced all 5 classes baseStats and uiBars to MMORPG Power Budget, added per-level statGrowth in recalculatePlayerStats, added sub-frame FPS remainder carryover in scheduleNextAttackTime, reworked all 5 class Passives + 20 MOBA x MMORPG skills (Recast E2, Shield Wall, Gravity 
- **PIXTEL v4.4.8 — Hero Model Perf (Cached Dash Tints, Lazy-Bake LRU, 7x7 Accessory Bake, Merged Lighter) & 5-Class Distinct Silhouettes** (`decision:20261207142904-pixtel-v448-hero`): Eliminated 2x per-frame silCv source-in re-tinting on dash via per-frame cached getTintedCanvas(); converted whiteCanvas/bleachedCanvas (pixelfxHeroModels) and left/white/bleached (heroSprites) to lazy-bake with true LRU caps (420/320); pre-baked 7x7 accessory sprites and merged 
- **PIXTEL v4.4.6 — Crisp 2x 60FPS Intro & Loading, Clean Kill/Skill VFX & Interactive Action-Gated Sân Tập Khởi Nguyên** (`decision:20261207135815-pixtel-v446-crisp`): Upgraded GBA Intro (960x540, baked Bayer skies, cached CanvasPattern wipe, prewarmed 5 heroes) and Loading Screen (2x backing buffer, offscreen scene/aura bakes, cached DOM rects, 60fps rAF progress bar); removed distracting yellow rings from crit-hit/poof/collect-burst and non-b

## Stale Files (Need Re-reading)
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
