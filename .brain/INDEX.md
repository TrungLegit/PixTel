# Project Brain Index
*Generated: 2026-12-01T00:52:03.220242+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (198 files)
- **.agents/** (38 files)
- **public/** (37 files)
- **(root)/** (14 files)
- **preview for devs/** (10 files)

## Central Nodes
- `file:src/game.ts` (file, 97 links): Added a one-key T shortcut for existing co-op location pings without changing offline controls.
- `file:tests/featureTests.ts` (file, 53 links): Regressions cover normalized account save keys, Guest session-only storage, malformed save cleanup and username length bounds.
- `file:src/systems/combat.ts` (file, 50 links): Added bounded underlevel and overlevel damage scaling while retaining stronger mitigation for underleveled challengers.
- `file:public/sfx/manifest.json` (file, 33 links): Generated metadata manifest for all 16 dual-format (.ogg/.mp3) 22050Hz Mono -3dBFS Retro 16-bit SFX clips.
- `file:src/main.ts` (file, 30 links): Bound Pause modal SFX volume slider and mute button to sfx.setVolume, sfx.toggleMute, and sfx.onChange.
- `file:src/ui/ItemReviewTooltip.ts` (file, 30 links): Triggered subtle rarity-aware item inspection SFX when opening the global item review scroll.
- `file:src/ui/HUD.ts` (file, 29 links): HUD reports Guest/account session state, disables Guest manual saves, and shows directional hints for offscreen teammates.
- `file:src/audio/chiptuneSynth.ts` (file, 24 links): Softened local and co-op footstep playback with lower gain, gentler filtered transients, and longer throttle windows.
- `file:src/ui/ForgeModal.ts` (file, 24 links): Added item selection, odds display, explicit sacrifice warnings, and reward feedback for randomized forge crafting.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS

## Recent Decisions
- **Keep Guest progress ephemeral and account saves namespaced** (`decision:20261201004826-keep-guest-progress-ephemeral`): Guest progress remains in sessionStorage with an in-memory fallback and never reads legacy unscoped localStorage; authenticated progress is sanitized and namespaced per normalized username, while legacy account data is migrated non-destructively.
- **Guided quest progression and co-op level fairness** (`decision:20261129143619-guided-quest-progression-and`): Auto-accept sequential main quests and guide players toward active objectives; use the sender's known co-op level for damage and apply level-gap and late-biome enemy scaling.
- **Add secure player accounts and separate forge salvage RNG** (`decision:20261129140926-add-secure-player-accounts`): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source
- **PIXTEL v3.3 Hybrid Retro 16-Bit JRPG SFX Engine, 2D Spatial Co-op Audio & Offline PWA SFX Bank** (`decision:20261126160929-pixtel-v33-hybrid-retro`): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- **PIXTEL v3.2.6 Zero-Overlap HUD, 16-Bit Contrast, [F11]/[V] Modes, Clean Name Filter & Starter Stash FTUE** (`decision:20261126152606-pixtel-v326-zerooverlap-hud`): Via QA Playtester <-> UI/UX Dev multi-agent teamwork, docked tutorial banner into .hud-left-stack (0 px^2 center overlap), capped/deduped slim top toast stack & synced currentBiome on respawn/teleport, boosted secondary text contrast & added [ ] glyphs, fixed hotbar LMB.../SPACE/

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
- `file:src/data/types.ts` (src/data/types.ts)
- `file:src/data/worldConfig.ts` (src/data/worldConfig.ts)
- `file:src/graphics/pixelfxHeroModels.ts` (src/graphics/pixelfxHeroModels.ts)
- `file:src/systems/ItemEffectSystem.ts` (src/systems/ItemEffectSystem.ts)
- `file:src/vfx/pixelfx/core/rig.js` (src/vfx/pixelfx/core/rig.js)
- `file:src/vfx/pixelfxTypes.ts` (src/vfx/pixelfxTypes.ts)
- `file:src/vfx/vfxManager.ts` (src/vfx/vfxManager.ts)
- `file:src/vite-env.d.ts` (src/vite-env.d.ts)
- `file:src/world/entities.ts` (src/world/entities.ts)
- `file:src/world/interactables.ts` (src/world/interactables.ts)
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
