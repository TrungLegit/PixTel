# Project Brain Index
*Generated: 2026-12-07T15:51:38.567615+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (303 files)
- **public/** (47 files)
- **tests/** (45 files)
- **.agents/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 144 links): Implemented class-specific resource max, sprint drain, regenDelay, Tinker +40% near-turret regen, and localized potion refill text with zero exhaustion.
- `file:tests/featureTests.ts` (file, 105 links): Updated legacy stamina assertions for v4.5.1 class resources and registered Suite 56 (144 total suites).
- `file:src/vfx/vfxManager.ts` (file, 99 links): Tightened crit-gold, death-poof, and collect-burst-legendary VFX scales to eliminate visual clutter.
- `file:src/data/types.ts` (file, 76 links): Core item/equipment type definitions extended with optional innateElement: CanonicalElement on ItemDef.
- `file:src/systems/combat.ts` (file, 67 links): Wired per-class resource costs, passive resource refunds, low-resource feedback, per-class Overdrive [Q] sources, firePrismBeam skill hitStyle, and _skillOverdriveSuppress anti-double-grant.
- `file:DEV_LOG.md` (file, 65 links): Recorded PIXTEL v4.5.1 snapshot and newest-first changelog entry above v4.5.0.
- `file:src/main.ts` (file, 51 links): Switched pause-to-title and external-logout transitions to play epic login title BGM instead of stopping music.
- `file:src/ui/HUD.ts` (file, 49 links): Themed #hud-st-fill per class (gradient/tag/tooltip/low-res/boosted-regen), added [E]/[E2]/[SPACE] resource cost badges, and updated LMB/E/Q/Dash tooltips.
- `file:src/data/items.ts` (file, 44 links): v4.4.4: Added 4 core forging materials to Mira's MERCHANT_STOCK alongside v4.4.3 Elemental Arsenal items.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.

## Recent Decisions
- **PIXTEL v4.5.1 5-Class Custom Resource System & Per-Class Overdrive [Q]** (`decision:20261207155127-pixtel-v451-5class-custom`): Implemented distinct per-class resource bars (Thể Lực TL 120, Ma Lực ML 140, Nội Năng NN 100, Điện Năng ĐN 120, Tập Trung TT 110) governing Sprint/Dash/Charge/E/E2 with class regenDelay, passive refunds, Tinker +40% near-turret regen, and zero turtle-walk exhaustion; plus per-cla
- **PIXTEL v4.5.0 MMORPG Power Budget, Per-Level statGrowth & MOBA x MMORPG 5-Class Rework** (`decision:20261207144259-pixtel-v450-mmorpg-power`): Rebalanced all 5 classes baseStats and uiBars to MMORPG Power Budget, added per-level statGrowth in recalculatePlayerStats, added sub-frame FPS remainder carryover in scheduleNextAttackTime, reworked all 5 class Passives + 20 MOBA x MMORPG skills (Recast E2, Shield Wall, Gravity 
- **PIXTEL v4.4.8 — Hero Model Perf (Cached Dash Tints, Lazy-Bake LRU, 7x7 Accessory Bake, Merged Lighter) & 5-Class Distinct Silhouettes** (`decision:20261207142904-pixtel-v448-hero`): Eliminated 2x per-frame silCv source-in re-tinting on dash via per-frame cached getTintedCanvas(); converted whiteCanvas/bleachedCanvas (pixelfxHeroModels) and left/white/bleached (heroSprites) to lazy-bake with true LRU caps (420/320); pre-baked 7x7 accessory sprites and merged 
- **PIXTEL v4.4.6 — Crisp 2x 60FPS Intro & Loading, Clean Kill/Skill VFX & Interactive Action-Gated Sân Tập Khởi Nguyên** (`decision:20261207135815-pixtel-v446-crisp`): Upgraded GBA Intro (960x540, baked Bayer skies, cached CanvasPattern wipe, prewarmed 5 heroes) and Loading Screen (2x backing buffer, offscreen scene/aura bakes, cached DOM rects, 60fps rAF progress bar); removed distracting yellow rings from crit-hit/poof/collect-burst and non-b
- **v4.4.5 Streamlined Pixel-Icon Forge, Expanded Layout & Zero-Obstruction Mobile HUD** (`decision:20261207134638-v445-streamlined-pixelicon-forge`): Replaced Forge text walls with a 0.85s 3-strike pixel hammer/anvil stage drawing real item icons and a live probability/pity meter; expanded desktop .modal-xl to 1160px; removed redundant PC combat slots from mobile bottom bar and lifted Portrait boss bar to top:82px; replaced mo

## Stale Files (Need Re-reading)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:src/data/tutorialSteps.ts` (src/data/tutorialSteps.ts)
- `file:src/systems/gachaSystem.ts` (src/systems/gachaSystem.ts)
- `file:src/ui/DialogueModal.ts` (src/ui/DialogueModal.ts)
- `file:src/ui/GachaModal.ts` (src/ui/GachaModal.ts)
- `file:src/vfx/pixelfx/fx/impacts/crit-hit.js` (src/vfx/pixelfx/fx/impacts/crit-hit.js)
- `file:src/vfx/pixelfx/fx/pickups/collect-burst.js` (src/vfx/pixelfx/fx/pickups/collect-burst.js)
- `file:src/vfx/pixelfx/fx/spawn/poof.js` (src/vfx/pixelfx/fx/spawn/poof.js)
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
