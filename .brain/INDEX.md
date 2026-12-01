# Project Brain Index
*Generated: 2026-12-01T01:34:24.621376+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (200 files)
- **.agents/** (38 files)
- **public/** (37 files)
- **(root)/** (14 files)
- **preview for devs/** (10 files)

## Central Nodes
- `file:src/game.ts` (file, 102 links): Gameplay runtime imports beginner-step data independently from the tutorial modal UI.
- `file:src/data/types.ts` (file, 66 links): SaveDataV2 now has an optional, additive progression section for trial completions, chronicle IDs and selected cosmetics.
- `file:tests/featureTests.ts` (file, 57 links): Feature regression suite imports beginner tutorial steps from the shared data module, keeping test assertions on the same canonical source as gameplay and HUD.
- `file:src/systems/combat.ts` (file, 50 links): Added bounded underlevel and overlevel damage scaling while retaining stronger mitigation for underleveled challengers.
- `file:public/sfx/manifest.json` (file, 33 links): Generated metadata manifest for all 16 dual-format (.ogg/.mp3) 22050Hz Mono -3dBFS Retro 16-bit SFX clips.
- `file:src/main.ts` (file, 32 links): Bootstraps PixTel and dynamically loads modal-only UI modules on demand, with stale-load guards and visible import errors.
- `file:src/ui/HUD.ts` (file, 32 links): Renders the gameplay HUD and consumes beginner-step data directly, keeping the tutorial modal out of the eager import graph.
- `file:src/ui/ItemReviewTooltip.ts` (file, 30 links): Triggered subtle rarity-aware item inspection SFX when opening the global item review scroll.
- `file:src/data/enemies.ts` (file, 26 links): Added four Batch 1 mobs to the enemy roster, increasing the roster to 23 species.
- `file:src/world/entities.ts` (file, 25 links): Player runtime can carry optional transient downed state for co-op rescue.

## Recent Decisions
- **Split eager modules by runtime domain** (`decision:20261201013208-split-eager-modules-by`): The lazy modal chunks leave the eager game entry above Vite's 500 kB threshold, so split always-used data, graphics, systems, VFX, world, audio, and dependencies into stable domain chunks rather than suppressing the warning.
- **Lazy-load optional UI screens to reduce bundle chunks** (`decision:20261201013105-lazyload-optional-ui-screens`): Load modal-only UI modules with dynamic imports when opened, and move shared beginner-step data out of TutorialModal so HUD/game do not eagerly pull the tutorial UI into the entry bundle. Preserve current modal behavior and report failed loads explicitly.
- **Add additive solo trials, chronicle, and cosmetics** (`decision:20261201010033-add-additive-solo-trials`): Keep solo challenge and cosmetic progress in an optional sanitized progression save namespace; define trial and chronicle catalogs separately, use existing world interactions and statistics, and leave item/enemy schemas unchanged.
- **Add host-validated co-op downed and revive flow** (`decision:20261201005637-add-hostvalidated-coop-downed`): In co-op, lethal damage enters a 20-second downed state instead of immediate respawn; a nearby teammate can request a revive once per 60 seconds, and the host validates both peer identity and current range before broadcasting recovery.
- **Keep Guest progress ephemeral and account saves namespaced** (`decision:20261201004826-keep-guest-progress-ephemeral`): Guest progress remains in sessionStorage with an in-memory fallback and never reads legacy unscoped localStorage; authenticated progress is sanitized and namespaced per normalized username, while legacy account data is migrated non-destructively.

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:preview for devs/2026-11-27-batch1-production-items-preview.md` (preview for devs/2026-11-27-batch1-production-items-preview.md)
- `file:preview for devs/README.md` (preview for devs/README.md)
- `file:src/assets/codixel-icons.png` (src/assets/codixel-icons.png)
- `file:src/data/equipments.ts` (src/data/equipments.ts)
- `file:src/data/lootTables.ts` (src/data/lootTables.ts)
- `file:src/data/recipes.ts` (src/data/recipes.ts)
- `file:src/data/worldConfig.ts` (src/data/worldConfig.ts)
- `file:src/graphics/pixelfxHeroModels.ts` (src/graphics/pixelfxHeroModels.ts)
- `file:src/systems/ItemEffectSystem.ts` (src/systems/ItemEffectSystem.ts)
- `file:src/vfx/pixelfx/core/rig.js` (src/vfx/pixelfx/core/rig.js)
- `file:src/vfx/pixelfxTypes.ts` (src/vfx/pixelfxTypes.ts)
- `file:src/vfx/vfxManager.ts` (src/vfx/vfxManager.ts)
- `file:src/vite-env.d.ts` (src/vite-env.d.ts)
- `file:src/world/worldMap.ts` (src/world/worldMap.ts)
- `file:tsconfig.json` (tsconfig.json)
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
