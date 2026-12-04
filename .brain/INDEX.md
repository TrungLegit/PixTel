# Project Brain Index
*Generated: 2026-12-04T09:02:22.990540+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (223 files)
- **public/** (40 files)
- **.agents/** (38 files)
- **(root)/** (19 files)
- **docs/** (16 files)

## Central Nodes
- `file:src/game.ts` (file, 120 links): Core loop integrating JuiceController, gfxSettings, map atlas/VFX warmup, Co-op target micro-freeze hitstop invariant, and zero-closure reusable drawList _render().
- `file:tests/featureTests.ts` (file, 77 links): Feature test harness (49 suites) including Suite 22 running runG2AnimSuite(), runG2VfxSuite(), and PixelSpriteAtlas lazy-load/isMapBaked assertions.
- `file:DEV_LOG.md` (file, 43 links): Project snapshot and newest-first changelog updated with Phase G2 Wave 2 integration, /dev/vfx split-chunk metrics, and @g2-verifier handoff.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/main.ts` (file, 36 links): Async bootstrap with /dev/vfx dynamic-import route guard (+0 KB main bundle) and bidirectional #modal-pause graphics/accessibility bindings via gfxSettings.
- `file:style.css` (file, 30 links): Stylesheet supporting --ui-font-scale responsive scaling, pause-modal graphics controls styling, and prefers-reduced-motion / data-reduced-motion accessibility rules.
- `file:src/world/entities.ts` (file, 27 links): Add openedAt timestamp on ChestEntity for 2-frame opening transition
- `file:src/data/worldConfig.ts` (file, 26 links): Add TOWN_NOTICE_BOARD_POS { tx: 83, ty: 79 } in Origin Town plaza
- `file:index.html` (file, 24 links): Game entry HTML with pause-modal VFX quality tier, screen-shake, flash/motion reduction, and UI font-scale controls wired to main.ts.
- `file:server/coopServer.ts` (file, 23 links): WebSocket co-op server validating all 31 HeroAttackKind values from pixelfxHeroModels via Record<HeroAttackKind, true> to avoid punch_1 fallback.

## Recent Decisions
- **Phase G2 Wave 2 Core and VFX Platform Integration** (`decision:20261204090202-phase-g2-wave-2`): Merged G2 asset pipeline, 0-GC AnimFSM, VFX/Juice platform, and isolated /dev/vfx workbench; synced 31 server attack kinds, pause graphics/a11y controls, and drawList-pooled _render() preserving hitboxes and Co-op hitstop invariant.
- **Wave 1 G0 Audit, G1 Research & 3 Style Options** (`decision:20261204080119-wave-1-g0-audit`): Merged 7 Wave 1 G0/G1 branches (0 code changes); aligned metrics (pixel_tinker, 23 enemies, 5 mini-bosses, 151 items, 44 skills, 29 reactions); approved VT323/Tiny5 + Be Vietnam Pro OFL; recommended PA-A backbone + PA-B VFX/telegraph + PA-C +5..+10/Boss aura for Checkpoint #1.
- **PR 5 Synced 2.5D Ground Teleporter Pads** (`decision:20261204071448-pr-5-synced-25d`): Synced 36x28 2.5D ground teleporter pads and getRenderablePortalsForWorld() into gfx/05-mines-env with live verification confirming zero jump and unobstructed E-W/N-S passage.
- **PR 5 PA1 Mines, Town Notice Board & Env Props** (`decision:20261204065204-pr-5-pa1-mines`): Added 3-stage depleted regenerating craters on resources, sculpted Lore/Trial/Class Altar/Notice Board ([F] opens Journal), upgraded Guardian Statues, and verified zero runtime canvas allocations.
- **PR 4 PA1 Biome Portal Archways** (`decision:20261204063548-pr-4-pa1-biome`): Replaced 14x8 fillRect portals with 36x42 carved rune arches sharing WAYPOINT_THEMES stone palettes, 4-frame swirling dimensional vortices, red seal chains when level-locked, and ASCII-safe mini hover plaques.

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.git` (.git)
- `file:package-lock.json` (package-lock.json)
- `file:package.json` (package.json)
- `file:preview for devs/2026-12-04-wave1-g0-g1-style-options-preview.md` (preview for devs/2026-12-04-wave1-g0-g1-style-options-preview.md)
- `file:src/graphics/codixelAtlas.ts` (src/graphics/codixelAtlas.ts)
- `file:src/graphics/pixelSprites.ts` (src/graphics/pixelSprites.ts)
- `file:src/vfx/pixelfx/core/font.js` (src/vfx/pixelfx/core/font.js)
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
- `file:.agents/skills/pixelfx/scripts/lib/png.mjs` (.agents/skills/pixelfx/scripts/lib/png.mjs)
- `file:.agents/skills/pixelfx/scripts/list.mjs` (.agents/skills/pixelfx/scripts/list.mjs)
