# Project Brain Index
*Generated: 2026-12-05T10:36:51.199583+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (269 files)
- **public/** (43 files)
- **.agents/** (38 files)
- **tests/** (33 files)
- **docs/** (32 files)

## Central Nodes
- `file:src/game.ts` (file, 137 links): Added getRequiredChargeSec/_canRangerCharge Crossbow gates, player vx/vy movement sync, Mobile Auto-Aim range cap >=280, Co-op hit_enemy pen/poise/weakPoint + maxBurst=16 + buffActive sync, and safe Overworld fast-travel follow in _syncCoopGuestMap.
- `file:src/data/types.ts` (file, 73 links): Added chroma_ranger ClassId, 8 Ranger shapes, bow/crossbow icons, RangerWeaponSpec, 10 Ranger WeaponSkillIds, and projDmgPct/projSpeedPct/rangePct/armorPenPct stats
- `file:src/systems/combat.ts` (file, 64 links): Fixed Ranger Crossbow charge/reload gates, Weak Point 0.28s ICD/+135deg shift/critMult/critDmgPct scaling, multi-arrow comboToken, muzzle wall safety, ws_elemental_arrow 34px AoE, ws_prism_quiver +30% ASPD, slow Crossbow shatter ticks, and Co-op armorPen/poiseBreak/weakPoint forw
- `file:DEV_LOG.md` (file, 50 links): Logged Chroma Ranger combat, Co-op sync, balance, UI, and regression test updates.
- `file:src/ui/HUD.ts` (file, 41 links): Added HUD badge for Ranger ws_prism_quiver +30% ASPD (quiverHasteTime) alongside Chromatic Hunt.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/ui/ItemReviewTooltip.ts` (file, 31 links): Added armorPenPct, projDmgPct, projSpeedPct, and rangePct rows to ItemReviewTooltip comparison.
- `file:src/systems/inventorySystem.ts` (file, 29 links): Wired Ranger critDmgBonus into critDmgPct, reset reload/ammo on weapon defId swap, and scored Ranger/magic stats in computeEquipScore.
- `file:src/world/entities.ts` (file, 27 links): Added quiverHasteTime and rangerWeaponDefId on PlayerEntity, weakPointIcd on EnemyEntity, and aoeRadius/aoeDmgMult/shatterMult on ProjectileEntity.

## Recent Decisions
- **Chroma Ranger Combat, Crossfire Weak Points & Slow Crossbow Boss-Cap Parity** (`decision:20261205103454-chroma-ranger-combat-crossfire`): Decided to keep clampBossSingleHitDamage thresholds untouched while giving slow heavy/precision crossbows delayed armor-pierce shatter ticks (_pendingShatterTicks) that work identically in Solo and Co-op Guest, enforce a 0.28s Weak Point ICD with +135deg crossfire angle shift, an
- **Split RANGER_WEAPON_SUBTYPE_PRESETS into src/data/rangerPresets.ts and use Token Bucket Co-op hit rate validation** (`decision:20261205093737-split-rangerweaponsubtypepresets-into-srcdatarangerpresetsts`): Moving static weapon subtype presets out of src/systems/attackSpeed.ts into src/data/rangerPresets.ts eliminated the game-data<->game-systems circular chunk TDZ in Vite production builds; Co-op Host hit validation uses a 6-burst token bucket per peer/enemy so multi-projectile bur
- **Ranger Class & FPS-Independent Attack Speed Architecture** (`decision:20261205083134-ranger-class-fpsindependent`): Add 5th class chroma_ranger (Xa Thu Tinh Linh / Ranger Marksman) with Bows (Shortbow, Longbow, Recurve, Elemental) and Crossbows (Light, Heavy, Repeating, Precision), time-based per-hero/weapon AttackCadenceProfile decoupled from render FPS, manual aim + Smart Auto-Aim mobile opt
- **PIXTEL v4.0.2 Multi-Device Co-op & Wave 4 HUD Stabilization** (`decision:20261205073114-pixtel-v402-multidevice-coop`): Integrated v4.0.1 upstream fixes with runtime API_BASE override for all clients, backend AccountClient fallback, expansion camp arena exclusion, BGM label alignment, partyBoxEl click delegation, and zero-overlap Wave 4 responsive HUD across 1280x720, 844x390, 667x375, and 390x844
- **Difficulty Overhaul, 4-Class Burst Smoothing & 4P Co-op Scaling** (`decision:20261205023617-difficulty-overhaul-4class-burst`): Boosted mid/late mob and boss stats/cadence, added Host-authoritative Co-op scaling (3.70x HP / 1.60x ATK in 4P) plus Guest local threat attacks, tiered Boss single-hit caps, and smoothed Knight/Mage AoE while preserving Lv1 town fairness.

## Stale Files (Need Re-reading)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:index.html` (index.html)
- `file:server/coopServer.ts` (server/coopServer.ts)
- `file:server/inMemoryRepository.ts` (server/inMemoryRepository.ts)
- `file:server/playerDataRepository.ts` (server/playerDataRepository.ts)
- `file:src/net/accountClient.ts` (src/net/accountClient.ts)
- `file:src/net/cloudSaveClient.ts` (src/net/cloudSaveClient.ts)
- `file:src/net/coopClient.ts` (src/net/coopClient.ts)
- `file:src/net/gameGatewayClient.ts` (src/net/gameGatewayClient.ts)
- `file:src/systems/saveSystem.ts` (src/systems/saveSystem.ts)
- `file:src/ui/ChatPanel.ts` (src/ui/ChatPanel.ts)
- `file:src/ui/CoopModal.ts` (src/ui/CoopModal.ts)
- `file:src/ui/HomeScreen.ts` (src/ui/HomeScreen.ts)
- `file:src/ui/hudPreGameRedesign.css` (src/ui/hudPreGameRedesign.css)
- `file:src/utils/playerName.ts` (src/utils/playerName.ts)
- `file:src/world/spawner.ts` (src/world/spawner.ts)
- `file:style.css` (style.css)
- `file:supabase/functions/pixtel-api/index.ts` (supabase/functions/pixtel-api/index.ts)
- `file:tests/featureTests.ts` (tests/featureTests.ts)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:src/assets/codixel-icons.json` (src/assets/codixel-icons.json)
- `file:src/assets/codixel-icons.png` (src/assets/codixel-icons.png)
- `file:src/audio/chiptuneSynth.ts` (src/audio/chiptuneSynth.ts)
- `file:src/data/attendanceRewards.ts` (src/data/attendanceRewards.ts)
- `file:src/data/equipments.ts` (src/data/equipments.ts)
- `file:src/data/gacha.ts` (src/data/gacha.ts)
- `file:src/data/hiddenItems.ts` (src/data/hiddenItems.ts)
- `file:src/data/items.ts` (src/data/items.ts)
- `file:src/data/recipes.ts` (src/data/recipes.ts)
- `file:src/graphics/heroSprites.ts` (src/graphics/heroSprites.ts)
- `file:src/graphics/itemIcons.ts` (src/graphics/itemIcons.ts)
- `file:src/graphics/pixelSprites.ts` (src/graphics/pixelSprites.ts)
- `file:src/systems/attackSpeed.ts` (src/systems/attackSpeed.ts)
- `file:src/ui/CutsceneModal.ts` (src/ui/CutsceneModal.ts)
- `file:src/ui/TutorialModal.ts` (src/ui/TutorialModal.ts)
- `file:src/vfx/pixelfx/core/rig.js` (src/vfx/pixelfx/core/rig.js)
- `file:tests/coopBalancePatchTests.ts` (tests/coopBalancePatchTests.ts)
- `file:tests/phase6WikiTests.ts` (tests/phase6WikiTests.ts)
- `file:tests/phase7AttendanceTests.ts` (tests/phase7AttendanceTests.ts)
- `file:.agents/skills/codixel/LICENSE` (.agents/skills/codixel/LICENSE)
- `file:.agents/skills/codixel/SKILL.md` (.agents/skills/codixel/SKILL.md)
- `file:.agents/skills/codixel/core/pixel.js` (.agents/skills/codixel/core/pixel.js)
- `file:.agents/skills/pixelfx/LICENSE` (.agents/skills/pixelfx/LICENSE)
- `file:.agents/skills/pixelfx/references/AUTHORING.md` (.agents/skills/pixelfx/references/AUTHORING.md)
- `file:.agents/skills/pixelfx/references/CATALOG.md` (.agents/skills/pixelfx/references/CATALOG.md)
- `file:.agents/skills/pixelfx/scripts/act.mjs` (.agents/skills/pixelfx/scripts/act.mjs)
