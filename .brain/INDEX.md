# Project Brain Index
*Generated: 2026-12-05T08:06:20.112453+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (281 files)
- **public/** (46 files)
- **.agents/** (38 files)
- **docs/** (32 files)
- **tests/** (32 files)

## Central Nodes
- `file:src/vfx/vfxManager.ts` (file, 93 links): Mutable viewport w/h with resize() for dynamic camera FOV.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/systems/saveSystem.ts` (file, 30 links): SaveSystem V2->V3 character migration, corrupt backup preservation, QuotaExceeded warning & scope migration.
- `file:src/data/enemies.ts` (file, 29 links): Rebalanced mid/late mobs, mini-bosses, and 8 bosses HP/ATK/DEF/BleachShield while keeping null_slime Lv1 fair.
- `decision:20261205080004-onboarding-16bit-architecture` (decision, 24 links): Implemented Onboarding behind ONBOARDING_ENABLED flag (?onboarding=0 fallback), with shared validators decoupled from src/data chunks (nameBank & servers free of cross-chunk runtime imports), scrypt/PBKDF2 dual Local/Remote AuthApi, Save V2->V3 character locking + corrupt backup 
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `file:src/ui/ClassSelect.ts` (file, 22 links): 3-region landscape Character Creation UI (4 hex classes, Male/Female, debounced name check) & Town Class Altar.
- `file:README.md` (file, 21 links): Updated project documentation with Onboarding screenshots, controls, and VITE_SERVER_URL / VITE_ONBOARDING_ENABLED.
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source

## Recent Decisions
- **Onboarding 16-bit Architecture & Cross-Chunk Boundary** (`decision:20261205080004-onboarding-16bit-architecture`): Implemented Onboarding behind ONBOARDING_ENABLED flag (?onboarding=0 fallback), with shared validators decoupled from src/data chunks (nameBank & servers free of cross-chunk runtime imports), scrypt/PBKDF2 dual Local/Remote AuthApi, Save V2->V3 character locking + corrupt backup 
- **PIXTEL v4.1.0 Migration off GitHub to Cloudflare Pages and GitLab CI/CD** (`decision:20261205064352-pixtel-v410-migration-off`): Migrated static hosting to https://pixtel.pages.dev/ (with pixtel.gitlab.io backup), replaced GitHub Actions with .gitlab-ci.yml + portable .forgejo/workflows/ci.yml + CLI npm run deploy, deployed pixtel-api v4 CORS, refactored Admin OAuth2 to GitLab/Forgejo, and removed .github/
- **Difficulty Overhaul, 4-Class Burst Smoothing & 4P Co-op Scaling** (`decision:20261205023617-difficulty-overhaul-4class-burst`): Boosted mid/late mob and boss stats/cadence, added Host-authoritative Co-op scaling (3.70x HP / 1.60x ATK in 4P) plus Guest local threat attacks, tiered Boss single-hit caps, and smoothed Knight/Mage AoE while preserving Lv1 town fairness.
- **Port Camera Zoom & Auto-Resolution cleanly onto origin/main** (`decision:20261205015832-port-camera-zoom`): Branched feat/camera-zoom-auto-res from origin/main (110ddc7) and ported only Camera Zoom, Auto-Resolution profiles, Pause Live Preview UI, minimap FOV box, and Suite 38 tests with zero multiplayer/combat/server edits.
- **Unified Merge: 10-Map Portal/Dungeon/NPC Redesign + Phase 3/4/6/7 with Wave 4 UI & Cloud Auth on main** (`decision:20261204155608-unified-merge-10map-portaldungeonnpc`): Merged db12afc into main (ea4c28c) via 4 Swarm workers preserving 10 maps, 8 escalating portal seals, Dungeon Sanctum stat gate, 10 specialist NPCs, Be Vietnam Pro typography, Phase 3/4/6/7 LiveOps/Trade/Guild/Wiki, Wave 4 16-bit UI/27 rigs, Cloud Auth/Chat, and Super Admin OAuth

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:DEV_LOG.md` (DEV_LOG.md)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
- `file:src/game.ts` (src/game.ts)
- `file:src/main.ts` (src/main.ts)
- `file:src/ui/HUD.ts` (src/ui/HUD.ts)
- `file:index.html` (index.html)
- `file:scripts/deploy.mjs` (scripts/deploy.mjs)
- `file:src/data/servers.ts` (src/data/servers.ts)
- `file:tests/onboardingTests.ts` (tests/onboardingTests.ts)
- `file:.env` (.env)
- `file:.env.example` (.env.example)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:public/data/wiki-catalog.json` (public/data/wiki-catalog.json)
- `file:public/sw.js` (public/sw.js)
- `file:server/coopServer.ts` (server/coopServer.ts)
- `file:src/audio/bgmSequencer.ts` (src/audio/bgmSequencer.ts)
- `file:src/audio/chiptuneSynth.ts` (src/audio/chiptuneSynth.ts)
- `file:src/data/classes.ts` (src/data/classes.ts)
- `file:src/data/items.ts` (src/data/items.ts)
- `file:src/data/types.ts` (src/data/types.ts)
- `file:src/graphics/paperDoll.ts` (src/graphics/paperDoll.ts)
- `file:src/graphics/pixelfxHeroModels.ts` (src/graphics/pixelfxHeroModels.ts)
- `file:src/net/protocol.ts` (src/net/protocol.ts)
- `file:src/ui/CoopModal.ts` (src/ui/CoopModal.ts)
- `file:src/ui/InventoryModal.ts` (src/ui/InventoryModal.ts)
- `file:src/ui/pixelLogo.ts` (src/ui/pixelLogo.ts)
- `file:src/vfx/pixelfx/core/rig.js` (src/vfx/pixelfx/core/rig.js)
- `file:src/vfx/pixelfxTypes.ts` (src/vfx/pixelfxTypes.ts)
- `file:src/vite-env.d.ts` (src/vite-env.d.ts)
- `file:src/world/entities.ts` (src/world/entities.ts)
- `file:style.css` (style.css)
- `file:tests/featureTests.ts` (tests/featureTests.ts)
- `file:tests/phase6WikiTests.ts` (tests/phase6WikiTests.ts)
- `file:tsconfig.server.json` (tsconfig.server.json)
- `file:vite.config.ts` (vite.config.ts)
- `file:AGENTS.md` (AGENTS.md)
- `file:GEMINI.md` (GEMINI.md)
- `file:docs/MAILBOX_AND_ADMIN.md` (docs/MAILBOX_AND_ADMIN.md)
- `file:docs/OPERATIONS.md` (docs/OPERATIONS.md)
- `file:docs/PROGRESS.md` (docs/PROGRESS.md)
- `file:docs/QA_PERFORMANCE_SECURITY_REPORT.md` (docs/QA_PERFORMANCE_SECURITY_REPORT.md)
- `file:docs/WIKI_ARCHITECTURE.md` (docs/WIKI_ARCHITECTURE.md)
- `file:docs/wiki-guides/faq.md` (docs/wiki-guides/faq.md)
- `file:package.json` (package.json)
- `file:public/robots.txt` (public/robots.txt)
- `file:public/sitemap.xml` (public/sitemap.xml)
- `file:render.yaml` (render.yaml)
- `file:scripts/buildWikiSeo.ts` (scripts/buildWikiSeo.ts)
- `file:scripts/restore.md` (scripts/restore.md)
- `file:server/adminService.ts` (server/adminService.ts)
- `file:server/inMemoryRepository.ts` (server/inMemoryRepository.ts)
- `file:server/playerDataRepository.ts` (server/playerDataRepository.ts)
- `file:src/admin/admin.css` (src/admin/admin.css)
- `file:src/admin/adminClient.ts` (src/admin/adminClient.ts)
- `file:src/admin/main.ts` (src/admin/main.ts)
