# Project Brain Index
*Generated: 2026-12-07T15:02:16.139562+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (303 files)
- **public/** (47 files)
- **tests/** (43 files)
- **.agents/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 141 links): Added Strafe & Kite tracking, Bit Rogue sharp-turn glitch flash, class stride cadence (+25% sprint, 1.3x Ranger Hunt), sprint trail motes, Co-op animFreezeTime, twin Rogue Ult Q clones, and subtle Ult Q backdrop flash.
- `file:tests/featureTests.ts` (file, 102 links): Registered Suite 54 (heroAnimationSystemTests) and isolated Mage Charged BUG 10 check from N3 Volt aura.
- `file:src/vfx/vfxManager.ts` (file, 99 links): Tightened crit-gold, death-poof, and collect-burst-legendary VFX scales to eliminate visual clutter.
- `file:src/data/types.ts` (file, 76 links): Core item/equipment type definitions extended with optional innateElement: CanonicalElement on ItemDef.
- `file:DEV_LOG.md` (file, 63 links): Logged PIXTEL v4.4.8 7-state hero animation overhaul and 5-class choreography.
- `file:src/systems/combat.ts` (file, 63 links): Wired 7-state attack/skill_e/ult_q choreography, Knight/Rogue E2 recasts, Mage N1-N3 Fire/Ice/Volt cycle, Tinker N3 chain bolt & proximity thruster, Ranger 2-arrow tumble & 1.3x Hunt, and 40-45ms N3 / 68ms Guard Break & Ult Q hitstop.
- `file:src/main.ts` (file, 51 links): Switched pause-to-title and external-logout transitions to play epic login title BGM instead of stopping music.
- `file:src/ui/HUD.ts` (file, 47 links): Added sleek 1-line action-only tutorial banner, Sân Tập Khởi Nguyên biome label, and body data-tut-focus pulsing button state.
- `file:server/coopServer.ts` (file, 44 links): Expanded VALID_ANIM_STATES to accept skill_e and ult_q and sanitized optional v4.4.8 animation fields in PlayerNetSnapshot.
- `file:src/data/items.ts` (file, 44 links): v4.4.4: Added 4 core forging materials to Mira's MERCHANT_STOCK alongside v4.4.3 Elemental Arsenal items.

## Recent Decisions
- **v4.4.8 7-State Hero Animation & Strafe-Kite Architecture** (`decision:20261207150107-v448-7state-hero-animation`): Expanded HeroAnimState from 5 to 7 states (adding skill_e and ult_q) while keeping HeroAttackKind at 41 keys for Gateway parity; implemented Upper/Lower Body Split via applyStrafeLegs in rig pose space, 2-frame Canvas2D Smear Arcs with 0 extra baked frames, and E2 recasts gated o
- **PIXTEL v4.4.6 — Crisp 2x 60FPS Intro & Loading, Clean Kill/Skill VFX & Interactive Action-Gated Sân Tập Khởi Nguyên** (`decision:20261207135815-pixtel-v446-crisp`): Upgraded GBA Intro (960x540, baked Bayer skies, cached CanvasPattern wipe, prewarmed 5 heroes) and Loading Screen (2x backing buffer, offscreen scene/aura bakes, cached DOM rects, 60fps rAF progress bar); removed distracting yellow rings from crit-hit/poof/collect-burst and non-b
- **v4.4.5 Streamlined Pixel-Icon Forge, Expanded Layout & Zero-Obstruction Mobile HUD** (`decision:20261207134638-v445-streamlined-pixelicon-forge`): Replaced Forge text walls with a 0.85s 3-strike pixel hammer/anvil stage drawing real item icons and a live probability/pity meter; expanded desktop .modal-xl to 1160px; removed redundant PC combat slots from mobile bottom bar and lifted Portrait boss bar to top:82px; replaced mo
- **v4.4.4 Clean Monster-Kill Loot & Gold Economy Utility** (`decision:20261207131248-v444-clean-monsterkill-loot`): Separated statistically pure roll tables from combat-layer drop curation (curateMonsterKillDrops: max 2/3/5 items, off-class remap or overflow->Gold) while keeping all 220 items obtainable, boosting monster Gold +35-45%, and adding clear Gold sinks (Mira forging mats, 5-min Gold 
- **PIXTEL v4.4.3 Elemental Arsenal & Ranger T2-T5 Progression** (`decision:20261207130254-pixtel-v443-elemental-arsenal`): Added 26 multi-element Lv.4-24 equipment items across all 5 classes and 9 elements, innate weapon elements (+0), 15 ItemEffectSystem combat passives, 2 3-piece sets (set_tempest_tide, set_frost_void), 26 Codixel 24x24 icons, and wired all orphaned Ranger T2-T5 drops, shops, gacha

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
- `file:src/data/tutorialSteps.ts` (src/data/tutorialSteps.ts)
- `file:src/systems/gachaSystem.ts` (src/systems/gachaSystem.ts)
- `file:src/ui/DialogueModal.ts` (src/ui/DialogueModal.ts)
- `file:src/ui/GachaModal.ts` (src/ui/GachaModal.ts)
- `file:src/ui/TutorialModal.ts` (src/ui/TutorialModal.ts)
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
- `file:.agents/skills/spritecook-polish-sprites/.gitignore` (.agents/skills/spritecook-polish-sprites/.gitignore)
