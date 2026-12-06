# Project Brain Index
*Generated: 2026-12-06T11:52:43.632366+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (299 files)
- **public/** (47 files)
- **.agents/** (38 files)
- **tests/** (36 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 137 links): Removed _drawStaminaWheel & sprint exhaustion; added _drawSkillAimIndicator, mobile Wild Rift drag-aim API, and Haste potion dashCd reset.
- `file:tests/featureTests.ts` (file, 97 links): Updated v4.3.6 expectations and added Suite 47 verifying all 5 deliverables (135/135 suites passing).
- `file:src/data/types.ts` (file, 74 links): Reduced EquipSlot & EQUIP_SLOTS strictly to 4 slots (weapon, helmet, armor, accessory).
- `file:DEV_LOG.md` (file, 60 links): Logged PIXTEL v4.3.6 release above v4.3.5 in Current Project Stage Snapshot and newest-first Nhật Ký Cập Nhật.
- `file:src/systems/combat.ts` (file, 60 links): Made performDash cooldown-only (no stamina drain/exhaust); added _resolveZoneTarget and upgraded LoL-style directional/zone/hit-and-run [E] skills.
- `file:src/ui/HUD.ts` (file, 45 links): Auto-collapses Co-op party & quest tracker on mobile, displays inline +N stat points in level pill, and hides dash stamina cost.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/systems/inventorySystem.ts` (file, 27 links): Auto-equips STARTER_WEAPON_BY_CLASS on new character start alongside starter HP/Haste/Might potions.
- `decision:20261205080004-onboarding-16bit-architecture` (decision, 24 links): Implemented Onboarding behind ONBOARDING_ENABLED flag (?onboarding=0 fallback), with shared validators decoupled from src/data chunks (nameBank & servers free of cross-chunk runtime imports), scrypt/PBKDF2 dual Local/Remote AuthApi, Save V2->V3 character locking + corrupt backup 

## Recent Decisions
- **PIXTEL v4.3.6: 4-Slot Gear, No Stamina Wheel, 5-Class Rebalance, LoL [E] Skills & Mobile HUD De-Clutter** (`decision:20261206115234-pixtel-v436-4slot-gear`): Removed boots slot (194 items across Weapon/Helmet/Armor/Ring + Potions, synced InventoryModal & HeroProfileModal), removed stamina wheel & sprint exhaust (cooldown-only Dash), rebalanced all 5 classes with auto-equipped starter weapons, upgraded [E] skills to LoL/Wild Rift direc
- **PIXTEL v4.3.5 Streamlined Pause & HUD Avatar Profile Rename** (`decision:20261206113027-pixtel-v435-streamlined-pause`): Removed 6 redundant buttons from #modal-pause leaving auto-saved top settings plus Save/Guest-Link-Email/Title at bottom with 2-column audio grid to eliminate vertical overflow; moved character rename to a pencil icon beside name inside a new HeroProfileModal opened from the top-
- **PIXTEL v4.3.4 Cloud-First Admin Auth on pixtel-api v8** (`decision:20261206104615-pixtel-v434-cloudfirst-admin`): Replayed Cloud-First Admin Auth onto 6ade84e with 201-item Edge catalog in pixtel-api v8, seeded user_roles super_admin entries, and promoted direct Username/Email + recovery login while keeping OAuth ready.
- **PIXTEL v4.3.3 Merged Release: v4.3.2 Cloud/Mockup UI + 16 Weapons + Dungeon Quest Rooms** (`decision:20261206092534-pixtel-v433-merged-release`): Cleanly merged eb702e7 onto ec11866 (v4.3.2 cloud parity, v4.3.1 resilience, v4.3.0 Carved-Bronze mockups, v4.2.3 Dash/Skill VFX), preserving 134/134 test suites clean.
- **PIXTEL v4.3.2 GitHub to Cloudflare Pages Auto-Sync and Supabase Cloud Shards** (`decision:20261206083226-pixtel-v432-github-to`): Synced 17 Supabase migrations, deployed pixtel-api v5 with unified mailbox/LiveOps/public endpoints, wired SupabaseCloudAuthApi for aethel-1..5 shards, restored GitHub Actions deploy-pages/keepalive/server/backup workflows, and added public/_worker.js auto-syncing pixtel.pages.de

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
- `file:.agents/skills/spritecook-polish-sprites/scripts/compare_alpha.py` (.agents/skills/spritecook-polish-sprites/scripts/compare_alpha.py)
- `file:.agents/skills/spritecook-polish-sprites/scripts/test_compare_alpha.py` (.agents/skills/spritecook-polish-sprites/scripts/test_compare_alpha.py)
- `file:.agents/skills/spritecook-upload-assets/SKILL.md` (.agents/skills/spritecook-upload-assets/SKILL.md)
- `file:.agents/skills/spritecook-use-assets-in-godot/SKILL.md` (.agents/skills/spritecook-use-assets-in-godot/SKILL.md)
- `file:.agents/skills/spritecook-use-assets-in-godot/agents/openai.yaml` (.agents/skills/spritecook-use-assets-in-godot/agents/openai.yaml)
