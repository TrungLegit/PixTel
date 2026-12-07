# Project Brain Index
*Generated: 2026-12-07T14:43:13.031434+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (303 files)
- **public/** (47 files)
- **tests/** (44 files)
- **.agents/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 143 links): Wired targeted Q casting, E2 recast FX, party_support reception, world-space visuals, and v4.4.8 live hero model signature cues directly to real v4.5.0 passive fields.
- `file:tests/featureTests.ts` (file, 104 links): Registered Suite 55 runClassReworkTests alongside v4.4.4-v4.4.8 suites (143 total suites).
- `file:src/vfx/vfxManager.ts` (file, 99 links): Tightened crit-gold, death-poof, and collect-burst-legendary VFX scales to eliminate visual clutter.
- `file:src/data/types.ts` (file, 76 links): Core item/equipment type definitions extended with optional innateElement: CanonicalElement on ItemDef.
- `file:src/systems/combat.ts` (file, 65 links): Implemented all 5 reworked class passives and 20 MOBA x MMORPG skills including E2 recast with weapon-swap guard, Shield Wall, Gravity Well, Shadow Anchor, Super Turrets, Weaken, and party_support.
- `file:DEV_LOG.md` (file, 64 links): Recorded PIXTEL v4.5.0 snapshot and newest-first changelog entry above v4.4.8..v4.4.4.
- `file:src/main.ts` (file, 51 links): Switched pause-to-title and external-logout transitions to play epic login title BGM instead of stopping music.
- `file:src/ui/HUD.ts` (file, 48 links): Added E2 Recast glowing countdown state on desktop [E] skill slot and updated class/passive/statGrowth tooltips.
- `file:src/data/items.ts` (file, 44 links): v4.4.4: Added 4 core forging materials to Mira's MERCHANT_STOCK alongside v4.4.3 Elemental Arsenal items.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.

## Recent Decisions
- **PIXTEL v4.5.0 MMORPG Power Budget, Per-Level statGrowth & MOBA x MMORPG 5-Class Rework** (`decision:20261207144259-pixtel-v450-mmorpg-power`): Rebalanced all 5 classes baseStats and uiBars to MMORPG Power Budget, added per-level statGrowth in recalculatePlayerStats, added sub-frame FPS remainder carryover in scheduleNextAttackTime, reworked all 5 class Passives + 20 MOBA x MMORPG skills (Recast E2, Shield Wall, Gravity 
- **PIXTEL v4.4.8 — Hero Model Perf (Cached Dash Tints, Lazy-Bake LRU, 7x7 Accessory Bake, Merged Lighter) & 5-Class Distinct Silhouettes** (`decision:20261207142904-pixtel-v448-hero`): Eliminated 2x per-frame silCv source-in re-tinting on dash via per-frame cached getTintedCanvas(); converted whiteCanvas/bleachedCanvas (pixelfxHeroModels) and left/white/bleached (heroSprites) to lazy-bake with true LRU caps (420/320); pre-baked 7x7 accessory sprites and merged 
- **PIXTEL v4.4.6 — Crisp 2x 60FPS Intro & Loading, Clean Kill/Skill VFX & Interactive Action-Gated Sân Tập Khởi Nguyên** (`decision:20261207135815-pixtel-v446-crisp`): Upgraded GBA Intro (960x540, baked Bayer skies, cached CanvasPattern wipe, prewarmed 5 heroes) and Loading Screen (2x backing buffer, offscreen scene/aura bakes, cached DOM rects, 60fps rAF progress bar); removed distracting yellow rings from crit-hit/poof/collect-burst and non-b
- **v4.4.5 Streamlined Pixel-Icon Forge, Expanded Layout & Zero-Obstruction Mobile HUD** (`decision:20261207134638-v445-streamlined-pixelicon-forge`): Replaced Forge text walls with a 0.85s 3-strike pixel hammer/anvil stage drawing real item icons and a live probability/pity meter; expanded desktop .modal-xl to 1160px; removed redundant PC combat slots from mobile bottom bar and lifted Portrait boss bar to top:82px; replaced mo
- **v4.4.4 Clean Monster-Kill Loot & Gold Economy Utility** (`decision:20261207131248-v444-clean-monsterkill-loot`): Separated statistically pure roll tables from combat-layer drop curation (curateMonsterKillDrops: max 2/3/5 items, off-class remap or overflow->Gold) while keeping all 220 items obtainable, boosting monster Gold +35-45%, and adding clear Gold sinks (Mira forging mats, 5-min Gold 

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
