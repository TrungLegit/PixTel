# Project Brain Index
*Generated: 2026-12-07T15:27:26.308677+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (303 files)
- **public/** (47 files)
- **tests/** (45 files)
- **.agents/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 144 links): Integrated Strafe & Kite strafeDir computation, +25% sprint walk cadence & trail particles, Bit Rogue turnFlash & glitch dots, Ranger 1.3x Hunt anim cadence, Co-op animFreezeTime, Ult Q backdrop flash & dual shake echo with v4.4.8/v4.5.0 live class visuals
- `file:tests/featureTests.ts` (file, 105 links): Registered all 144 feature suites including Suite 54 (v4.4.8 Model Perf/Silhouettes), Suite 55 (v4.5.0 Class Rework) and Suite 56 (v4.5.1 Hero Animation System)
- `file:src/vfx/vfxManager.ts` (file, 99 links): Tightened crit-gold, death-poof, and collect-burst-legendary VFX scales to eliminate visual clutter.
- `file:src/data/types.ts` (file, 76 links): Core item/equipment type definitions extended with optional innateElement: CanonicalElement on ItemDef.
- `file:src/systems/combat.ts` (file, 67 links): Merged v4.5.0 MOBA x MMORPG 5-class rework (passives, skillRecastKind E2, Shield Wall, Gravity Well, Shadow Anchor, Super Turrets) with v4.5.1 7-state animation triggers, Ranger E 2-arrow tumble, 60fps hitstop (40-45ms N3, 68ms Guard Break & Q) & Knight Q dual shake echo
- `file:DEV_LOG.md` (file, 66 links): Logged PIXTEL v4.5.1 7-State Hero Animation Overhaul cleanly merged atop v4.4.8 and v4.5.0
- `file:src/main.ts` (file, 51 links): Switched pause-to-title and external-logout transitions to play epic login title BGM instead of stopping music.
- `file:src/ui/HUD.ts` (file, 48 links): Added E2 Recast glowing countdown state on desktop [E] skill slot and updated class/passive/statGrowth tooltips.
- `file:server/coopServer.ts` (file, 45 links): Expanded VALID_ANIM_STATES to all 7 hero animation states (including skill_e and ult_q) and clamped comboStep/strafeDir/skillRecast/sprinting/attackElement in Co-op snapshots
- `file:src/data/items.ts` (file, 44 links): v4.4.4: Added 4 core forging materials to Mira's MERCHANT_STOCK alongside v4.4.3 Elemental Arsenal items.

## Recent Decisions
- **v4.5.1 7-State Animation Overhaul merged with v4.4.8 Single-Pass Lighter Perf & v4.5.0 Unified E2 Recast** (`decision:20261207152724-v451-7state-animation-overhaul`): Unified v4.5.1 7-state hero choreography (Strafe & Kite leg split, Smear Arcs, 60fps hitstop) cleanly atop v4.4.8 (cached getTintedCanvas, LRU 420, single merged lighter composite pass) and v4.5.0 (skillRecastKind E2 system & 5-class MOBA x MMORPG rework) so all 144 suites pass w
- **PIXTEL v4.5.0 MMORPG Power Budget, Per-Level statGrowth & MOBA x MMORPG 5-Class Rework** (`decision:20261207144259-pixtel-v450-mmorpg-power`): Rebalanced all 5 classes baseStats and uiBars to MMORPG Power Budget, added per-level statGrowth in recalculatePlayerStats, added sub-frame FPS remainder carryover in scheduleNextAttackTime, reworked all 5 class Passives + 20 MOBA x MMORPG skills (Recast E2, Shield Wall, Gravity 
- **PIXTEL v4.4.8 — Hero Model Perf (Cached Dash Tints, Lazy-Bake LRU, 7x7 Accessory Bake, Merged Lighter) & 5-Class Distinct Silhouettes** (`decision:20261207142904-pixtel-v448-hero`): Eliminated 2x per-frame silCv source-in re-tinting on dash via per-frame cached getTintedCanvas(); converted whiteCanvas/bleachedCanvas (pixelfxHeroModels) and left/white/bleached (heroSprites) to lazy-bake with true LRU caps (420/320); pre-baked 7x7 accessory sprites and merged 
- **PIXTEL v4.4.6 — Crisp 2x 60FPS Intro & Loading, Clean Kill/Skill VFX & Interactive Action-Gated Sân Tập Khởi Nguyên** (`decision:20261207135815-pixtel-v446-crisp`): Upgraded GBA Intro (960x540, baked Bayer skies, cached CanvasPattern wipe, prewarmed 5 heroes) and Loading Screen (2x backing buffer, offscreen scene/aura bakes, cached DOM rects, 60fps rAF progress bar); removed distracting yellow rings from crit-hit/poof/collect-burst and non-b
- **v4.4.5 Streamlined Pixel-Icon Forge, Expanded Layout & Zero-Obstruction Mobile HUD** (`decision:20261207134638-v445-streamlined-pixelicon-forge`): Replaced Forge text walls with a 0.85s 3-strike pixel hammer/anvil stage drawing real item icons and a live probability/pity meter; expanded desktop .modal-xl to 1160px; removed redundant PC combat slots from mobile bottom bar and lifted Portrait boss bar to top:82px; replaced mo

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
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
