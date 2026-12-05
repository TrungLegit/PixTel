# Project Brain Index
*Generated: 2026-12-05T06:18:06.983480+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (263 files)
- **public/** (43 files)
- **.agents/** (38 files)
- **docs/** (32 files)
- **tests/** (31 files)

## Central Nodes
- `file:src/vfx/vfxManager.ts` (file, 93 links): Mutable viewport w/h with resize() for dynamic camera FOV.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `file:src/main.ts` (file, 40 links): Pause Modal camera zoom controls with live preview, preset buttons, slider, and reset-to-auto.
- `file:src/ui/HUD.ts` (file, 40 links): Draws live cyan camera FOV outline rectangle on the minimap matching active viewW/viewH.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/data/enemies.ts` (file, 29 links): Rebalanced mid/late mobs, mini-bosses, and 8 bosses HP/ATK/DEF/BleachShield while keeping null_slime Lv1 fair.
- `file:style.css` (file, 29 links): Styled .pause-camera-box and translucent Pause backdrop for live camera preview with >=12px Be Vietnam Pro font sizes.
- `file:index.html` (file, 27 links): Added .pause-camera-box UI block inside #modal-pause for Camera Zoom presets and slider.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source

## Recent Decisions
- **Difficulty Overhaul, 4-Class Burst Smoothing & 4P Co-op Scaling** (`decision:20261205023617-difficulty-overhaul-4class-burst`): Boosted mid/late mob and boss stats/cadence, added Host-authoritative Co-op scaling (3.70x HP / 1.60x ATK in 4P) plus Guest local threat attacks, tiered Boss single-hit caps, and smoothed Knight/Mage AoE while preserving Lv1 town fairness.
- **Port Camera Zoom & Auto-Resolution cleanly onto origin/main** (`decision:20261205015832-port-camera-zoom`): Branched feat/camera-zoom-auto-res from origin/main (110ddc7) and ported only Camera Zoom, Auto-Resolution profiles, Pause Live Preview UI, minimap FOV box, and Suite 38 tests with zero multiplayer/combat/server edits.
- **Unified Merge: 10-Map Portal/Dungeon/NPC Redesign + Phase 3/4/6/7 with Wave 4 UI & Cloud Auth on main** (`decision:20261204155608-unified-merge-10map-portaldungeonnpc`): Merged db12afc into main (ea4c28c) via 4 Swarm workers preserving 10 maps, 8 escalating portal seals, Dungeon Sanctum stat gate, 10 specialist NPCs, Be Vietnam Pro typography, Phase 3/4/6/7 LiveOps/Trade/Guild/Wiki, Wave 4 16-bit UI/27 rigs, Cloud Auth/Chat, and Super Admin OAuth
- **Replace open 4-corner town shortcuts with 10-map sealed progression, Spawn Dungeon stat gate, Anti-Snowball, and 10 regional NPCs** (`decision:20261204125956-replace-open-4corner-town`): Enclosed starter town + outskirts (Lv1-2), 8 escalating PORTAL_UNLOCK_RULES, repeatable town_to_dungeon stat+level gate (Lv>=10, ATK+MAG>=75, DEF>=35, MaxHP>=480), Boss 1-3 tier attenuation + Soft Level-Tier Gear Sync + 18% boss hit cap, and 10 functional regional NPCs.
- **Redesign Steps 2-3 Proposal (Awaiting Step 4 Approval)** (`decision:20261204113659-redesign-steps-23-proposal`): Authored DESIGN_RESEARCH.md and GAME_DESIGN.md presenting Lean (A), Balanced Live-RPG (B recommended), and Full Expansion (C) options without modifying gameplay code

## Stale Files (Need Re-reading)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:DEV_LOG.md` (DEV_LOG.md)
- `file:docs/ITEM_VISUAL_REPORT.md` (docs/ITEM_VISUAL_REPORT.md)
- `file:preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md` (preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md)
- `file:preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md` (preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md)
- `file:preview for devs/2026-11-26-v3.0-new-items-preview.md` (preview for devs/2026-11-26-v3.0-new-items-preview.md)
- `file:preview for devs/2026-11-26-v3.1-core16-items-inventory-ui-preview.md` (preview for devs/2026-11-26-v3.1-core16-items-inventory-ui-preview.md)
- `file:preview for devs/2026-11-26-v3.1.1-pixelfx-hd-graphics-overhaul.md` (preview for devs/2026-11-26-v3.1.1-pixelfx-hd-graphics-overhaul.md)
- `file:preview for devs/2026-12-04-ui-hud-overhaul-and-wave4-mobs-bosses-preview.md` (preview for devs/2026-12-04-ui-hud-overhaul-and-wave4-mobs-bosses-preview.md)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
- `file:scripts/build_digits_font.py` (scripts/build_digits_font.py)
- `file:scripts/build_rigged_enemies.ts` (scripts/build_rigged_enemies.ts)
- `file:scripts/extract_core16_sprites.py` (scripts/extract_core16_sprites.py)
- `file:scripts/extract_enemy_sprites.py` (scripts/extract_enemy_sprites.py)
- `file:src/assets/codixel-enemies.json` (src/assets/codixel-enemies.json)
- `file:src/data/classes.ts` (src/data/classes.ts)
- `file:src/data/equipments.ts` (src/data/equipments.ts)
- `file:src/data/exoticItems.ts` (src/data/exoticItems.ts)
- `file:src/data/gacha.ts` (src/data/gacha.ts)
- `file:src/data/sets.ts` (src/data/sets.ts)
- `file:src/game.ts` (src/game.ts)
- `file:src/graphics/bossRigDefs.ts` (src/graphics/bossRigDefs.ts)
- `file:src/graphics/mobRigDefs.ts` (src/graphics/mobRigDefs.ts)
- `file:src/graphics/pixelCraft.ts` (src/graphics/pixelCraft.ts)
- `file:src/graphics/skeletalRig.ts` (src/graphics/skeletalRig.ts)
- `file:src/graphics/tileRenderer.ts` (src/graphics/tileRenderer.ts)
- `file:src/net/coopClient.ts` (src/net/coopClient.ts)
- `file:src/net/protocol.ts` (src/net/protocol.ts)
- `file:src/systems/cameraSettings.ts` (src/systems/cameraSettings.ts)
- `file:src/systems/combat.ts` (src/systems/combat.ts)
- `file:src/systems/inventorySystem.ts` (src/systems/inventorySystem.ts)
- `file:src/types/item.ts` (src/types/item.ts)
- `file:src/ui/HomeScreen.ts` (src/ui/HomeScreen.ts)
- `file:src/ui/pixelLogo.ts` (src/ui/pixelLogo.ts)
- `file:src/ui/pixelUiKit.ts` (src/ui/pixelUiKit.ts)
- `file:src/vfx/pixelfx/fx/pixtel/bleed-slash.js` (src/vfx/pixelfx/fx/pixtel/bleed-slash.js)
- `file:src/vfx/pixelfx/fx/pixtel/cursed-aura.js` (src/vfx/pixelfx/fx/pixtel/cursed-aura.js)
- `file:src/vfx/pixelfx/fx/pixtel/eclipse-reap.js` (src/vfx/pixelfx/fx/pixtel/eclipse-reap.js)
- `file:src/vfx/pixelfx/fx/pixtel/ember-nova.js` (src/vfx/pixelfx/fx/pixtel/ember-nova.js)
