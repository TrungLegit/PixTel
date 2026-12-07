# Project Brain Index
*Generated: 2026-12-07T14:50:15.231809+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (303 files)
- **public/** (47 files)
- **tests/** (43 files)
- **.agents/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 143 links): Skipped _render() when !running or document.hidden, reused persistent _drawList, and computed worldMouse once per _render() frame for _getInteractFocusMode.
- `file:src/vfx/vfxManager.ts` (file, 99 links): Trimmed synchronous warmup() eager list to 8 core starter presets and deferred remaining presets to requestIdleCallback prioritySkillPresets.
- `file:DEV_LOG.md` (file, 63 links): Added PIXTEL v4.4.8+ Performance Optimization Swarm entry and updated current project stage snapshot.
- `file:src/ui/HUD.ts` (file, 48 links): Added _el(id) element cache with detachment fallback, change-detection signature guards across HUD DOM updates, and skipped _drawMinimap() when !running or activeModal is open.
- `file:server/coopServer.ts` (file, 45 links): Added O(1) gatewayPeerByUserId Map, pre-serialized sendRaw/broadcastJson helpers, and 3s TTL cache for GET /api/items/overrides with PATCH invalidation.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `decision:20261207130254-pixtel-v443-elemental-arsenal` (decision, 26 links): Added 26 multi-element Lv.4-24 equipment items across all 5 classes and 9 elements, innate weapon elements (+0), 15 ItemEffectSystem combat passives, 2 3-piece sets (set_tempest_tide, set_frost_void), 26 Codixel 24x24 icons, and wired all orphaned Ranger T2-T5 drops, shops, gacha
- `file:src/audio/chiptuneSynth.ts` (file, 25 links): Throttled preloadHybridBank() to max 3 concurrent workers prioritized by step_* -> UI/common SFX -> boss_roar_*.
- `decision:20261206124241-pixtel-v440-character-profile` (decision, 24 links): Upgraded unified HeroProfileModal (#modal-hero-profile, [C]) into a 4-tab Calling Card & FX Studio + Co-op Teammate Inspector (preserving Rename Pencil, Guild card & 4-slot gear), added 16 pixel avatars, #Tagname, About Me, 8 animated Co-op overhead nameplate FX, 9 running ribbon

## Recent Decisions
- **PIXTEL v4.4.8+ Performance Optimization Swarm** (`decision:20261207145011-pixtel-v448-performance-optimization`): Merged 4 parallel optimization tracks on perf/swarm-optimizations: (1) Bundle/SW: lazy PeerJS, split vendor-supabase/vendor-peerjs/game-account, eliminated Circular chunk warning, pruned 49 unused --ui-* CSS vars, slimmed sw.js v4.4-perf; (2) Render: skipped _render when !running
- **PIXTEL v4.4.8 — Hero Model Perf (Cached Dash Tints, Lazy-Bake LRU, 7x7 Accessory Bake, Merged Lighter) & 5-Class Distinct Silhouettes** (`decision:20261207142904-pixtel-v448-hero`): Eliminated 2x per-frame silCv source-in re-tinting on dash via per-frame cached getTintedCanvas(); converted whiteCanvas/bleachedCanvas (pixelfxHeroModels) and left/white/bleached (heroSprites) to lazy-bake with true LRU caps (420/320); pre-baked 7x7 accessory sprites and merged 
- **PIXTEL v4.4.6 — Crisp 2x 60FPS Intro & Loading, Clean Kill/Skill VFX & Interactive Action-Gated Sân Tập Khởi Nguyên** (`decision:20261207135815-pixtel-v446-crisp`): Upgraded GBA Intro (960x540, baked Bayer skies, cached CanvasPattern wipe, prewarmed 5 heroes) and Loading Screen (2x backing buffer, offscreen scene/aura bakes, cached DOM rects, 60fps rAF progress bar); removed distracting yellow rings from crit-hit/poof/collect-burst and non-b
- **v4.4.5 Streamlined Pixel-Icon Forge, Expanded Layout & Zero-Obstruction Mobile HUD** (`decision:20261207134638-v445-streamlined-pixelicon-forge`): Replaced Forge text walls with a 0.85s 3-strike pixel hammer/anvil stage drawing real item icons and a live probability/pity meter; expanded desktop .modal-xl to 1160px; removed redundant PC combat slots from mobile bottom bar and lifted Portrait boss bar to top:82px; replaced mo
- **v4.4.4 Clean Monster-Kill Loot & Gold Economy Utility** (`decision:20261207131248-v444-clean-monsterkill-loot`): Separated statistically pure roll tables from combat-layer drop curation (curateMonsterKillDrops: max 2/3/5 items, off-class remap or overflow->Gold) while keeping all 220 items obtainable, boosting monster Gold +35-45%, and adding clear Gold sinks (Mira forging mats, 5-min Gold 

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
- `file:.agents/skills/spritecook-generate-tilesets/SKILL.md` (.agents/skills/spritecook-generate-tilesets/SKILL.md)
- `file:.agents/skills/spritecook-polish-sprites/.gitignore` (.agents/skills/spritecook-polish-sprites/.gitignore)
