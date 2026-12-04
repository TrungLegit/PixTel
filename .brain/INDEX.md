# Project Brain Index
*Generated: 2026-12-04T11:17:50.483528+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (240 files)
- **public/** (40 files)
- **.agents/** (38 files)
- **docs/** (23 files)
- **(root)/** (19 files)

## Central Nodes
- `file:src/game.ts` (file, 125 links): Wire 13-state hero anims, town idle rest, PA-A NPC badges, MU loot beams, bag-full throttle & WorldEnvRenderer
- `file:tests/featureTests.ts` (file, 78 links): Add Suite 23 verifying 151/151 items, 4x13 heroes, radius=5.5, INTERACT_RANGE=32, 9-biome WorldEnv & G5/G7 prototypes
- `file:DEV_LOG.md` (file, 48 links): Add Wave 3 Batch & Wave 4 Prototype Gate release log entry
- `file:src/main.ts` (file, 38 links): Load VT323 + Be Vietnam Pro SIL OFL fonts & pa1Theme.css in main entry
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:style.css` (file, 31 links): Apply PA-A wood-bronze bevels, pa1-modal-pop, AA #8492c4 muted text, ui-font-scale & 44px mobile touch targets
- `file:src/graphics/pixelfxHeroModels.ts` (file, 29 links): Implement 4-class 13-state hero animations, accessory+enhance cache keys, PA-C weapon glints & revive/downed layers
- `file:src/data/worldConfig.ts` (file, 26 links): Add TOWN_NOTICE_BOARD_POS { tx: 83, ty: 79 } in Origin Town plaza
- `file:src/graphics/itemIcons.ts` (file, 24 links): Wire drawProceduralItemIcon into drawItemIcon eliminating 16x16 live fallbacks across all 151 items
- `file:server/coopServer.ts` (file, 24 links): Expand VALID_ANIM_STATES to all 13 HeroAnimState values

## Recent Decisions
- **Wave 3 Batch Production & Wave 4 Prototype Gate (G5/G7)** (`decision:20261204111748-wave-3-batch-production`): Completed G3/G4/G6/G8 live game integration and delivered G5 Boss/Elite + G7 Combat VFX prototypes on /dev/vfx (7 plugins) pending Gate approval.
- **Wave 2 G2 Foundation & Wave 3 Vertical Slice Prototypes** (`decision:20261204102411-wave-2-g2-foundation`): Merged Wave 3 vertical slices (feat/g3-ui-ux, feat/g4-entities-anim, feat/g6-items-loot, feat/g8-world-map) onto Wave 2 G2 foundation f54c6ef into feat/wave3-proto-showcase with 0 merge conflicts and 5 auto-discovered /dev/vfx plugins; generated 4x overview & live showcase, conso
- **Phase G2 Wave 2 Core and VFX Platform Integration** (`decision:20261204090202-phase-g2-wave-2`): Merged G2 asset pipeline, 0-GC AnimFSM, VFX/Juice platform, and isolated /dev/vfx workbench; synced 31 server attack kinds, pause graphics/a11y controls, and drawList-pooled _render() preserving hitboxes and Co-op hitstop invariant.
- **Wave 1 G0 Audit, G1 Research & 3 Style Options** (`decision:20261204080119-wave-1-g0-audit`): Merged 7 Wave 1 G0/G1 branches (0 code changes); aligned metrics (pixel_tinker, 23 enemies, 5 mini-bosses, 151 items, 44 skills, 29 reactions); approved VT323/Tiny5 + Be Vietnam Pro OFL; recommended PA-A backbone + PA-B VFX/telegraph + PA-C +5..+10/Boss aura for Checkpoint #1.
- **PR 5 Synced 2.5D Ground Teleporter Pads** (`decision:20261204071448-pr-5-synced-25d`): Synced 36x28 2.5D ground teleporter pads and getRenderablePortalsForWorld() into gfx/05-mines-env with live verification confirming zero jump and unobstructed E-W/N-S passage.

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.git` (.git)
- `file:preview for devs/2026-12-04-wave2-g2-and-wave3-prototypes-preview.md` (preview for devs/2026-12-04-wave2-g2-and-wave3-prototypes-preview.md)
- `file:preview for devs/README.md` (preview for devs/README.md)
- `file:src/dev/vfxWorkbench.ts` (src/dev/vfxWorkbench.ts)
- `file:src/net/coopClient.ts` (src/net/coopClient.ts)
- `file:src/ui/HUD.ts` (src/ui/HUD.ts)
- `file:src/ui/InventoryModal.ts` (src/ui/InventoryModal.ts)
- `file:src/ui/WorldMapModal.ts` (src/ui/WorldMapModal.ts)
- `file:src/world/entities.ts` (src/world/entities.ts)
- `file:package-lock.json` (package-lock.json)
- `file:package.json` (package.json)
- `file:preview for devs/2026-12-04-wave1-g0-g1-style-options-preview.md` (preview for devs/2026-12-04-wave1-g0-g1-style-options-preview.md)
- `file:src/graphics/codixelAtlas.ts` (src/graphics/codixelAtlas.ts)
- `file:src/graphics/pixelSprites.ts` (src/graphics/pixelSprites.ts)
- `file:src/vfx/pixelfx/fx/pixtel/boss-telegraph.js` (src/vfx/pixelfx/fx/pixtel/boss-telegraph.js)
- `file:src/vfx/vfxManager.ts` (src/vfx/vfxManager.ts)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
- `file:README.md` (README.md)
- `file:preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md` (preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md)
- `file:preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md` (preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md)
- `file:preview for devs/2026-11-26-v3.0-new-items-preview.md` (preview for devs/2026-11-26-v3.0-new-items-preview.md)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:render.yaml` (render.yaml)
- `file:scripts/build_digits_font.py` (scripts/build_digits_font.py)
- `file:scripts/extract_enemy_sprites.py` (scripts/extract_enemy_sprites.py)
- `file:src/assets/codixel-paperdoll.json` (src/assets/codixel-paperdoll.json)
- `file:src/config/api.ts` (src/config/api.ts)
- `file:src/data/exoticItems.ts` (src/data/exoticItems.ts)
- `file:src/data/gacha.ts` (src/data/gacha.ts)
- `file:src/graphics/chestModels.ts` (src/graphics/chestModels.ts)
- `file:src/graphics/enemyAtlas.ts` (src/graphics/enemyAtlas.ts)
- `file:src/graphics/envInteractableModels.ts` (src/graphics/envInteractableModels.ts)
- `file:src/graphics/heroSprites.ts` (src/graphics/heroSprites.ts)
- `file:src/graphics/interactHighlight.ts` (src/graphics/interactHighlight.ts)
- `file:src/graphics/npcModels.ts` (src/graphics/npcModels.ts)
- `file:src/graphics/pillarModels.ts` (src/graphics/pillarModels.ts)
- `file:src/graphics/pixelCraft.ts` (src/graphics/pixelCraft.ts)
- `file:src/graphics/tileRenderer.ts` (src/graphics/tileRenderer.ts)
- `file:src/graphics/worldSprites.ts` (src/graphics/worldSprites.ts)
- `file:src/ui/pixelLogo.ts` (src/ui/pixelLogo.ts)
- `file:src/vfx/pixelfx/fx/pixtel/hex-shield.js` (src/vfx/pixelfx/fx/pixtel/hex-shield.js)
- `file:src/vfx/pixelfx/fx/pixtel/leaf-storm.js` (src/vfx/pixelfx/fx/pixtel/leaf-storm.js)
- `file:src/vfx/pixelfx/fx/pixtel/rainbow-burst.js` (src/vfx/pixelfx/fx/pixtel/rainbow-burst.js)
- `file:src/vfx/pixelfx/fx/pixtel/sonic-wave.js` (src/vfx/pixelfx/fx/pixtel/sonic-wave.js)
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
