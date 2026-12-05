# Project Brain Index
*Generated: 2026-12-05T09:38:09.512591+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (266 files)
- **public/** (43 files)
- **.agents/** (38 files)
- **docs/** (32 files)
- **tests/** (32 files)

## Central Nodes
- `file:src/data/types.ts` (file, 73 links): Added chroma_ranger ClassId, 8 Ranger shapes, bow/crossbow icons, RangerWeaponSpec, 10 Ranger WeaponSkillIds, and projDmgPct/projSpeedPct/rangePct/armorPenPct stats
- `file:src/systems/combat.ts` (file, 60 links): Implemented Ranger bow/crossbow attacks, Precision Combo, Boss Weak Point evaluation, Chromatic Hunt Q, Quickstep/Piercing/Volley skills, Armor Penetration, and FPS-independent nextAttackTime scheduling.
- `file:DEV_LOG.md` (file, 48 links): Prepended PIXTEL v4.1.0 changelog entry documenting Chroma Ranger class, 8 bow/crossbow subtypes, FPS-independent cadence, and verification
- `file:server/coopServer.ts` (file, 42 links): Added chroma_ranger and all 41 HeroAttackKinds to Co-op WebSocket state validation
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `file:src/ui/HUD.ts` (file, 40 links): Added Ranger skill icons, ammo/combo/Chromatic Hunt badges, and live effective attack cadence display
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/graphics/pixelfxHeroModels.ts` (file, 27 links): Added chroma_ranger hero rig pose frames for 10 bow and crossbow attack animations
- `file:src/world/spawner.ts` (file, 23 links): Filtered non-sanctum expansion regular camps >= 12 tiles outside bossArenas with fallbacks.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS

## Recent Decisions
- **Split RANGER_WEAPON_SUBTYPE_PRESETS into src/data/rangerPresets.ts and use Token Bucket Co-op hit rate validation** (`decision:20261205093737-split-rangerweaponsubtypepresets-into-srcdatarangerpresetsts`): Moving static weapon subtype presets out of src/systems/attackSpeed.ts into src/data/rangerPresets.ts eliminated the game-data<->game-systems circular chunk TDZ in Vite production builds; Co-op Host hit validation uses a 6-burst token bucket per peer/enemy so multi-projectile bur
- **Ranger Class & FPS-Independent Attack Speed Architecture** (`decision:20261205083134-ranger-class-fpsindependent`): Add 5th class chroma_ranger (Xa Thu Tinh Linh / Ranger Marksman) with Bows (Shortbow, Longbow, Recurve, Elemental) and Crossbows (Light, Heavy, Repeating, Precision), time-based per-hero/weapon AttackCadenceProfile decoupled from render FPS, manual aim + Smart Auto-Aim mobile opt
- **PIXTEL v4.0.2 Multi-Device Co-op & Wave 4 HUD Stabilization** (`decision:20261205073114-pixtel-v402-multidevice-coop`): Integrated v4.0.1 upstream fixes with runtime API_BASE override for all clients, backend AccountClient fallback, expansion camp arena exclusion, BGM label alignment, partyBoxEl click delegation, and zero-overlap Wave 4 responsive HUD across 1280x720, 844x390, 667x375, and 390x844
- **Difficulty Overhaul, 4-Class Burst Smoothing & 4P Co-op Scaling** (`decision:20261205023617-difficulty-overhaul-4class-burst`): Boosted mid/late mob and boss stats/cadence, added Host-authoritative Co-op scaling (3.70x HP / 1.60x ATK in 4P) plus Guest local threat attacks, tiered Boss single-hit caps, and smoothed Knight/Mage AoE while preserving Lv1 town fairness.
- **Port Camera Zoom & Auto-Resolution cleanly onto origin/main** (`decision:20261205015832-port-camera-zoom`): Branched feat/camera-zoom-auto-res from origin/main (110ddc7) and ported only Camera Zoom, Auto-Resolution profiles, Pause Live Preview UI, minimap FOV box, and Suite 38 tests with zero multiplayer/combat/server edits.

## Stale Files (Need Re-reading)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:docs/wiki-guides/class-builds.md` (docs/wiki-guides/class-builds.md)
- `file:index.html` (index.html)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
- `file:src/assets/codixel-icons.json` (src/assets/codixel-icons.json)
- `file:src/assets/codixel-icons.png` (src/assets/codixel-icons.png)
- `file:src/audio/chiptuneSynth.ts` (src/audio/chiptuneSynth.ts)
- `file:src/data/attendanceRewards.ts` (src/data/attendanceRewards.ts)
- `file:src/data/equipments.ts` (src/data/equipments.ts)
- `file:src/data/gacha.ts` (src/data/gacha.ts)
- `file:src/data/hiddenItems.ts` (src/data/hiddenItems.ts)
- `file:src/data/items.ts` (src/data/items.ts)
- `file:src/data/rangerItems.ts` (src/data/rangerItems.ts)
- `file:src/data/recipes.ts` (src/data/recipes.ts)
- `file:src/game.ts` (src/game.ts)
- `file:src/graphics/heroSprites.ts` (src/graphics/heroSprites.ts)
- `file:src/graphics/itemIcons.ts` (src/graphics/itemIcons.ts)
- `file:src/graphics/pixelSprites.ts` (src/graphics/pixelSprites.ts)
- `file:src/net/protocol.ts` (src/net/protocol.ts)
- `file:src/systems/attackSpeed.ts` (src/systems/attackSpeed.ts)
- `file:src/systems/inventorySystem.ts` (src/systems/inventorySystem.ts)
- `file:src/systems/saveSystem.ts` (src/systems/saveSystem.ts)
- `file:src/ui/CutsceneModal.ts` (src/ui/CutsceneModal.ts)
- `file:src/ui/HomeScreen.ts` (src/ui/HomeScreen.ts)
- `file:src/ui/TutorialModal.ts` (src/ui/TutorialModal.ts)
- `file:src/vfx/pixelfx/core/rig.js` (src/vfx/pixelfx/core/rig.js)
- `file:src/wiki/renderCatalogPages.ts` (src/wiki/renderCatalogPages.ts)
- `file:src/world/entities.ts` (src/world/entities.ts)
- `file:style.css` (style.css)
- `file:tests/coopBalancePatchTests.ts` (tests/coopBalancePatchTests.ts)
- `file:tests/featureTests.ts` (tests/featureTests.ts)
- `file:tests/phase6WikiTests.ts` (tests/phase6WikiTests.ts)
- `file:tests/phase7AttendanceTests.ts` (tests/phase7AttendanceTests.ts)
- `file:tests/rangerClassTests.ts` (tests/rangerClassTests.ts)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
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
