# Project Brain Index
*Generated: 2026-12-06T08:55:39.866273+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (289 files)
- **public/** (46 files)
- **.agents/** (38 files)
- **tests/** (35 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 135 links): Integrated DungeonRunController, Kho Ga Shisa claim, un-split carry rewards, BUG-V41-01/04 fixes, and fixed switchClassInTown auto-reequip (!isFtueUnarmedStashMode).
- `file:tests/featureTests.ts` (file, 97 links): Registered Suite 43 (runDungeonRoomsAndSlotsTests) and added Suite 44 covering VoiceChat symmetry, BUG-V41-01/02/04, requiredLevel, 1.0x Carry, Chroma Ranger, EXPANSION_WEAPONS & server WS gating.
- `file:src/data/types.ts` (file, 73 links): Added DungeonQuestCategory mapping helpers, ItemDef.requiredLevel/isCosmetic, ItemInstance.requiredLevel, and SaveDataV2.equippedAbilityId/friendIds.
- `file:src/systems/combat.ts` (file, 59 links): Added inDungeonRoom full-power 1.0x carry multiplier via computeDungeonCarryDamageMultiplier and equippedAbilityId override in performSkillE.
- `file:DEV_LOG.md` (file, 55 links): Recorded PIXTEL v4.2.2 release entry reconciling Cloudflare v4.2.1 with Ranger, 5-category gear, 16 expansion weapons, Dungeon Rooms & 3-platform QA.
- `file:server/coopServer.ts` (file, 43 links): Enforced Dungeon/Trading level locks on server and allowed independent OAuth2 /api/admin/* routes without requiring Supabase accountVerifier.
- `file:src/main.ts` (file, 42 links): Passed { onboardingManaged: onboardingActive } into HomeScreenUI to stop background AccountClient scope races.
- `file:src/ui/HUD.ts` (file, 41 links): Added #hud-dungeon-pill room/difficulty/friend/Shisa status strip and priority Co-op [F] interact prompts.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.

## Recent Decisions
- **PIXTEL v4.2.2 Cloudflare Reconciliation, 5-Category Gear & Dungeon Quest Rooms** (`decision:20261206085514-pixtel-v422-cloudflare-reconciliation`): Unified chu0n6-iot Ranger/Co-op work with v4.2.1 onboarding & https://pixtel.pages.dev/; kept canonical EQUIP_SLOTS under 5 Dungeon Quest UI categories; added 16 T2-T5 weapons + Dungeon Rooms/Carry/Shisa engine; verified across PC, Android & iPhone/iPad with 0 overlaps & 0 consol
- **Wave 2a Core Systems, Netcode & Cloudflare Fixes** (`decision:20261206072250-wave-2a-core-systems`): Allowed microphone=(self) in public/_headers, guarded HomeScreen onboarding scope race, enforced ItemInstance/Def requiredLevel on equip while keeping Trade/Bag/Stash unrestricted, added inDungeonRoom 1.0x carry + equippedAbilityId, fixed BUG-V41-01/02/04, wired DungeonRunControl
- **PIXTEL v4.2.1 Onboarding Integration Hardening and Live Pages Cutover** (`decision:20261205081236-pixtel-v421-onboarding-integration`): Completed 16-bit Onboarding integration (LoginScene, AuthModal, 3-region Character Creation, RenameModal, Save V3 migration, SaveSystemOptions injection, cross-server session & loopback URL guards) and deployed live to https://pixtel.pages.dev/.
- **Onboarding 16-bit Architecture & Cross-Chunk Boundary** (`decision:20261205080004-onboarding-16bit-architecture`): Implemented Onboarding behind ONBOARDING_ENABLED flag (?onboarding=0 fallback), with shared validators decoupled from src/data chunks (nameBank & servers free of cross-chunk runtime imports), scrypt/PBKDF2 dual Local/Remote AuthApi, Save V2->V3 character locking + corrupt backup 
- **PIXTEL v4.1.0 Migration off GitHub to Cloudflare Pages and GitLab CI/CD** (`decision:20261205064352-pixtel-v410-migration-off`): Migrated static hosting to https://pixtel.pages.dev/ (with pixtel.gitlab.io backup), replaced GitHub Actions with .gitlab-ci.yml + portable .forgejo/workflows/ci.yml + CLI npm run deploy, deployed pixtel-api v4 CORS, refactored Admin OAuth2 to GitLab/Forgejo, and removed .github/

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:index.html` (index.html)
- `file:public/data/map-drops.csv` (public/data/map-drops.csv)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
- `file:public/sitemap.xml` (public/sitemap.xml)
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
