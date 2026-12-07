# Project Brain Index
*Generated: 2026-12-07T13:05:06.678993+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (302 files)
- **public/** (47 files)
- **.agents/** (38 files)
- **tests/** (38 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 139 links): Stamped accountId in snapshots, deduplicated public vs co-op players, pruned stale public players (>12s), synced co-op room codes to Gateway, and added broadcastGatewayPresenceNow.
- `file:tests/featureTests.ts` (file, 100 links): Master test runner executing all 137 suites including Suite 49 (runElementalArsenalTests).
- `file:src/data/types.ts` (file, 76 links): Core item/equipment type definitions extended with optional innateElement: CanonicalElement on ItemDef.
- `file:DEV_LOG.md` (file, 63 links): Project DEV_LOG updated with PIXTEL v4.4.3 Elemental Arsenal & Complete Ranger T2-T5 Bow/Crossbow/T3 Gear Progression.
- `file:src/systems/combat.ts` (file, 62 links): Combat engine updated so _resolveWeaponElement and Chroma Ranger shots apply ItemDef.innateElement at +0 while +5 infusedElement overrides, plus dealPassiveDamage callback passed to onDash.
- `file:src/data/items.ts` (file, 44 links): Master item registry (220 items) and MERCHANT_STOCK expanded with T2/T3 Ranger bows, crossbows, T3 armor, and multi-class elemental weapons.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/ui/ItemReviewTooltip.ts` (file, 31 links): Item inspection tooltip displays innate element badge, bow/crossbow subtype & magazine capacity, and minimum required level.
- `decision:20261207130254-pixtel-v443-elemental-arsenal` (decision, 26 links): Added 26 multi-element Lv.4-24 equipment items across all 5 classes and 9 elements, innate weapon elements (+0), 15 ItemEffectSystem combat passives, 2 3-piece sets (set_tempest_tide, set_frost_void), 26 Codixel 24x24 icons, and wired all orphaned Ranger T2-T5 drops, shops, gacha

## Recent Decisions
- **PIXTEL v4.4.3 Elemental Arsenal & Ranger T2-T5 Progression** (`decision:20261207130254-pixtel-v443-elemental-arsenal`): Added 26 multi-element Lv.4-24 equipment items across all 5 classes and 9 elements, innate weapon elements (+0), 15 ItemEffectSystem combat passives, 2 3-piece sets (set_tempest_tide, set_frost_void), 26 Codixel 24x24 icons, and wired all orphaned Ranger T2-T5 drops, shops, gacha
- **Cloud player_online_presence and Overworld Gateway Sync (v4.4.2)** (`decision:20261206170648-cloud-playeronlinepresence-and-overworld`): Replaced hardcoded 0 shard counts and 10m lease guesses with 45s TTL public.player_online_presence heartbeats, Overworld biome grouping on Cloud Realtime, UUID identity normalization, presence_request join handshake, and 10s Admin auto-refresh.
- **PIXTEL v4.4.0 Character Profile Studio, Co-op Nameplate FX, Running Ribbons & 20 Creative Achievements** (`decision:20261206124241-pixtel-v440-character-profile`): Upgraded unified HeroProfileModal (#modal-hero-profile, [C]) into a 4-tab Calling Card & FX Studio + Co-op Teammate Inspector (preserving Rename Pencil, Guild card & 4-slot gear), added 16 pixel avatars, #Tagname, About Me, 8 animated Co-op overhead nameplate FX, 9 running ribbon
- **Hybrid PeerJS + Supabase Cloud Relay Co-op & Minimal UI** (`decision:20261206115954-hybrid-peerjs-supabase`): Added Supabase Realtime Broadcast/Presence Cloud Relay fallback behind PeerJS WebRTC P2P (7.5s timeout, 95ms high-freq coalescing, NAT traversal, PeerJS reconnect/collision retry, HTTPS ws:// guard) and simplified #modal-coop with accordions and 4-8 char code pre-check.
- **PIXTEL v4.3.6: 4-Slot Gear, No Stamina Wheel, 5-Class Rebalance, LoL [E] Skills & Mobile HUD De-Clutter** (`decision:20261206115234-pixtel-v436-4slot-gear`): Removed boots slot (194 items across Weapon/Helmet/Armor/Ring + Potions, synced InventoryModal & HeroProfileModal), removed stamina wheel & sprint exhaust (cooldown-only Dash), rebalanced all 5 classes with auto-equipped starter weapons, upgraded [E] skills to LoL/Wild Rift direc

## Stale Files (Need Re-reading)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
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
- `file:.agents/skills/spritecook-polish-sprites/scripts/compare_alpha.py` (.agents/skills/spritecook-polish-sprites/scripts/compare_alpha.py)
- `file:.agents/skills/spritecook-polish-sprites/scripts/test_compare_alpha.py` (.agents/skills/spritecook-polish-sprites/scripts/test_compare_alpha.py)
