# Project Brain Index
*Generated: 2026-12-06T10:55:22.857040+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (298 files)
- **public/** (47 files)
- **.agents/** (38 files)
- **tests/** (36 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 136 links): Merged v4.3.1 crash resilience with DungeonRunController, Kho Ga Shisa claim, un-split carry rewards, BUG-V41-01/04 fixes, and switchClassInTown auto-reequip.
- `file:DEV_LOG.md` (file, 60 links): Added 17:58 hotfix note for _worker.js /admin Pretty-URL 308 redirect loop fix.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `decision:20261205080004-onboarding-16bit-architecture` (decision, 24 links): Implemented Onboarding behind ONBOARDING_ENABLED flag (?onboarding=0 fallback), with shared validators decoupled from src/data chunks (nameBank & servers free of cross-chunk runtime imports), scrypt/PBKDF2 dual Local/Remote AuthApi, Save V2->V3 character locking + corrupt backup 
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source
- `decision:20261205081236-pixtel-v421-onboarding-integration` (decision, 15 links): Completed 16-bit Onboarding integration (LoginScene, AuthModal, 3-region Character Creation, RenameModal, Save V3 migration, SaveSystemOptions injection, cross-server session & loopback URL guards) and deployed live to https://pixtel.pages.dev/.
- `decision:20261201010033-add-additive-solo-trials` (decision, 13 links): Keep solo challenge and cosmetic progress in an optional sanitized progression save namespace; define trial and chronicle catalogs separately, use existing world interactions and statistics, and leave item/enemy schemas unchanged.
- `decision:20261129143619-guided-quest-progression-and` (decision, 12 links): Auto-accept sequential main quests and guide players toward active objectives; use the sender's known co-op level for damage and apply level-gap and late-biome enemy scaling.

## Recent Decisions
- **PIXTEL v4.3.4 Cloud-First Admin Auth on pixtel-api v8** (`decision:20261206104615-pixtel-v434-cloudfirst-admin`): Replayed Cloud-First Admin Auth onto 6ade84e with 201-item Edge catalog in pixtel-api v8, seeded user_roles super_admin entries, and promoted direct Username/Email + recovery login while keeping OAuth ready.
- **PIXTEL v4.3.3 Merged Release: v4.3.2 Cloud/Mockup UI + 16 Weapons + Dungeon Quest Rooms** (`decision:20261206092534-pixtel-v433-merged-release`): Cleanly merged eb702e7 onto ec11866 (v4.3.2 cloud parity, v4.3.1 resilience, v4.3.0 Carved-Bronze mockups, v4.2.3 Dash/Skill VFX), preserving 134/134 test suites clean.
- **PIXTEL v4.3.2 GitHub to Cloudflare Pages Auto-Sync and Supabase Cloud Shards** (`decision:20261206083226-pixtel-v432-github-to`): Synced 17 Supabase migrations, deployed pixtel-api v5 with unified mailbox/LiveOps/public endpoints, wired SupabaseCloudAuthApi for aethel-1..5 shards, restored GitHub Actions deploy-pages/keepalive/server/backup workflows, and added public/_worker.js auto-syncing pixtel.pages.de
- **PIXTEL v4.3.0 Adaptive PC/Mobile UI & HD Verification** (`decision:20261205161728-pixtel-v430-adaptive-pcmobile`): Completed 79-PNG carved-bronze UI overhaul across 7 screens and 4 viewports with zero gameplay/data/net/test changes; added Node-DOM guards in InventoryModal/ItemReviewTooltip so 130/130 tests pass.
- **UI Overhaul Matching 7 Carved-Bronze Reference Mockups** (`decision:20261205124306-ui-overhaul-matching-7`): Restyled all 7 UI screens (ClassSelect, HUD, Inventory/Tooltip, Quest/Dialogue, WorldMap, Login, Loading) in carved-bronze 16-bit aesthetic matching docs/ui-reference/ with zero logic/data/test edits.

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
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
