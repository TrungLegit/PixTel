# Project Brain Index
*Generated: 2026-12-06T11:30:48.775458+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (299 files)
- **public/** (47 files)
- **.agents/** (38 files)
- **tests/** (36 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 136 links): Added 'hero_profile' to ModalId union for HUD avatar Character Profile modal.
- `file:DEV_LOG.md` (file, 60 links): Added PIXTEL v4.3.5 log entry for streamlined Pause modal, HUD avatar Character Profile modal, and NPC Shop rename flow.
- `file:src/main.ts` (file, 48 links): Removed 6 clutter Pause menu buttons, wired HeroProfileModalUI + universal fallback RenameModalUI, and refreshed profile on rename/guild changes.
- `file:src/ui/HUD.ts` (file, 45 links): Wired clickable/keyboard-accessible .hud-avatar-frame to toggle hero_profile modal and guarded mobile stats drawer toggle.
- `file:src/data/items.ts` (file, 43 links): Renamed rename_ticket display name and passive hint to 'The Doi Ten' referencing avatar pencil trigger and Mira shop.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:style.css` (file, 30 links): Arranged SFX/BGM in compact 2-column grid and capped #modal-pause height to min(92dvh, 720px) preventing overflow.
- `file:index.html` (file, 30 links): Streamlined #modal-pause bottom actions to Save / Guest Link Email / Return to Title, added role=button to HUD avatar, and added #modal-hero-profile.
- `decision:20261205080004-onboarding-16bit-architecture` (decision, 24 links): Implemented Onboarding behind ONBOARDING_ENABLED flag (?onboarding=0 fallback), with shared validators decoupled from src/data chunks (nameBank & servers free of cross-chunk runtime imports), scrypt/PBKDF2 dual Local/Remote AuthApi, Save V2->V3 character locking + corrupt backup 

## Recent Decisions
- **PIXTEL v4.3.5 Streamlined Pause & HUD Avatar Profile Rename** (`decision:20261206113027-pixtel-v435-streamlined-pause`): Removed 6 redundant buttons from #modal-pause leaving auto-saved top settings plus Save/Guest-Link-Email/Title at bottom with 2-column audio grid to eliminate vertical overflow; moved character rename to a pencil icon beside name inside a new HeroProfileModal opened from the top-
- **PIXTEL v4.3.4 Cloud-First Admin Auth on pixtel-api v8** (`decision:20261206104615-pixtel-v434-cloudfirst-admin`): Replayed Cloud-First Admin Auth onto 6ade84e with 201-item Edge catalog in pixtel-api v8, seeded user_roles super_admin entries, and promoted direct Username/Email + recovery login while keeping OAuth ready.
- **PIXTEL v4.3.3 Merged Release: v4.3.2 Cloud/Mockup UI + 16 Weapons + Dungeon Quest Rooms** (`decision:20261206092534-pixtel-v433-merged-release`): Cleanly merged eb702e7 onto ec11866 (v4.3.2 cloud parity, v4.3.1 resilience, v4.3.0 Carved-Bronze mockups, v4.2.3 Dash/Skill VFX), preserving 134/134 test suites clean.
- **PIXTEL v4.3.2 GitHub to Cloudflare Pages Auto-Sync and Supabase Cloud Shards** (`decision:20261206083226-pixtel-v432-github-to`): Synced 17 Supabase migrations, deployed pixtel-api v5 with unified mailbox/LiveOps/public endpoints, wired SupabaseCloudAuthApi for aethel-1..5 shards, restored GitHub Actions deploy-pages/keepalive/server/backup workflows, and added public/_worker.js auto-syncing pixtel.pages.de
- **PIXTEL v4.3.0 Adaptive PC/Mobile UI & HD Verification** (`decision:20261205161728-pixtel-v430-adaptive-pcmobile`): Completed 79-PNG carved-bronze UI overhaul across 7 screens and 4 viewports with zero gameplay/data/net/test changes; added Node-DOM guards in InventoryModal/ItemReviewTooltip so 130/130 tests pass.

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
- `file:.agents/skills/spritecook-polish-sprites/SKILL.md` (.agents/skills/spritecook-polish-sprites/SKILL.md)
- `file:.agents/skills/spritecook-polish-sprites/scripts/compare_alpha.py` (.agents/skills/spritecook-polish-sprites/scripts/compare_alpha.py)
- `file:.agents/skills/spritecook-polish-sprites/scripts/test_compare_alpha.py` (.agents/skills/spritecook-polish-sprites/scripts/test_compare_alpha.py)
- `file:.agents/skills/spritecook-upload-assets/SKILL.md` (.agents/skills/spritecook-upload-assets/SKILL.md)
- `file:.agents/skills/spritecook-use-assets-in-godot/SKILL.md` (.agents/skills/spritecook-use-assets-in-godot/SKILL.md)
- `file:.agents/skills/spritecook-use-assets-in-godot/agents/openai.yaml` (.agents/skills/spritecook-use-assets-in-godot/agents/openai.yaml)
