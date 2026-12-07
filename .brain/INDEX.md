# Project Brain Index
*Generated: 2026-12-07T13:04:30.816807+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (301 files)
- **public/** (47 files)
- **.agents/** (38 files)
- **tests/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 139 links): Curated Co-op guest drops, added buyGoldBlessing and goldPct buff support, replaced cryptic LOOT! pickup text with real item names, and added stacked Gold coin visuals.
- `file:src/systems/combat.ts` (file, 61 links): Wired curateMonsterKillDrops and goldBuffPct multiplier into monster/boss kill loot pipeline and ticked goldBuffTime.
- `file:src/ui/HUD.ts` (file, 47 links): Made #hud-gold interactive with live #hud-gold-guide popover showing 5 Gold uses and affordability, plus active Gold Blessing buff icon.
- `file:src/data/items.ts` (file, 43 links): Added 4 core forging materials (iron ore, glitch core, prism shard, quartz shard) to Mira's MERCHANT_STOCK as practical Gold sinks.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/data/enemies.ts` (file, 29 links): Buffed Gold drop ranges across all 27 enemies and bosses (+35-45%) so Gold is the primary, rewarding combat drop.
- `decision:20261206124241-pixtel-v440-character-profile` (decision, 24 links): Upgraded unified HeroProfileModal (#modal-hero-profile, [C]) into a 4-tab Calling Card & FX Studio + Co-op Teammate Inspector (preserving Rename Pencil, Guild card & 4-slot gear), added 16 pixel avatars, #Tagname, About Me, 8 animated Co-op overhead nameplate FX, 9 running ribbon
- `decision:20261205080004-onboarding-16bit-architecture` (decision, 24 links): Implemented Onboarding behind ONBOARDING_ENABLED flag (?onboarding=0 fallback), with shared validators decoupled from src/data chunks (nameBank & servers free of cross-chunk runtime imports), scrypt/PBKDF2 dual Local/Remote AuthApi, Save V2->V3 character locking + corrupt backup 
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS

## Recent Decisions
- **v4.4.3 Clean Monster-Kill Loot & Gold Economy Utility** (`decision:20261207130346-v443-clean-monsterkill-loot`): Separated statistically pure roll tables from combat-layer drop curation (curateMonsterKillDrops: max 2/3/5 items, off-class remap or overflow->Gold) while boosting monster Gold +35-45% and adding clear Gold sinks (Mira forging mats, 5-min Gold Blessings, Gacha Key Gold buy) plus
- **Cloud player_online_presence and Overworld Gateway Sync (v4.4.2)** (`decision:20261206170648-cloud-playeronlinepresence-and-overworld`): Replaced hardcoded 0 shard counts and 10m lease guesses with 45s TTL public.player_online_presence heartbeats, Overworld biome grouping on Cloud Realtime, UUID identity normalization, presence_request join handshake, and 10s Admin auto-refresh.
- **PIXTEL v4.4.0 Character Profile Studio, Co-op Nameplate FX, Running Ribbons & 20 Creative Achievements** (`decision:20261206124241-pixtel-v440-character-profile`): Upgraded unified HeroProfileModal (#modal-hero-profile, [C]) into a 4-tab Calling Card & FX Studio + Co-op Teammate Inspector (preserving Rename Pencil, Guild card & 4-slot gear), added 16 pixel avatars, #Tagname, About Me, 8 animated Co-op overhead nameplate FX, 9 running ribbon
- **Hybrid PeerJS + Supabase Cloud Relay Co-op & Minimal UI** (`decision:20261206115954-hybrid-peerjs-supabase`): Added Supabase Realtime Broadcast/Presence Cloud Relay fallback behind PeerJS WebRTC P2P (7.5s timeout, 95ms high-freq coalescing, NAT traversal, PeerJS reconnect/collision retry, HTTPS ws:// guard) and simplified #modal-coop with accordions and 4-8 char code pre-check.
- **PIXTEL v4.3.6: 4-Slot Gear, No Stamina Wheel, 5-Class Rebalance, LoL [E] Skills & Mobile HUD De-Clutter** (`decision:20261206115234-pixtel-v436-4slot-gear`): Removed boots slot (194 items across Weapon/Helmet/Armor/Ring + Potions, synced InventoryModal & HeroProfileModal), removed stamina wheel & sprint exhaust (cooldown-only Dash), rebalanced all 5 classes with auto-equipped starter weapons, upgraded [E] skills to LoL/Wild Rift direc

## Stale Files (Need Re-reading)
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
- `file:.agents/skills/spritecook-polish-sprites/SKILL.md` (.agents/skills/spritecook-polish-sprites/SKILL.md)
