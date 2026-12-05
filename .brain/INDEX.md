# Project Brain Index
*Generated: 2026-12-05T06:43:54.336166+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (263 files)
- **public/** (46 files)
- **.agents/** (38 files)
- **docs/** (32 files)
- **tests/** (31 files)

## Central Nodes
- `file:src/vfx/vfxManager.ts` (file, 93 links): Mutable viewport w/h with resize() for dynamic camera FOV.
- `file:DEV_LOG.md` (file, 50 links): Updated current snapshot and prepended PIXTEL v4.1.0 zero-GitHub migration log entry
- `file:server/coopServer.ts` (file, 43 links): Updated CORS origins to pixtel.pages.dev and wildcard preview subdomains, /api/admin/auth/oauth/* routes, and PUBLIC_SITE_URL password reset fallback
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `file:src/main.ts` (file, 40 links): Pause Modal camera zoom controls with live preview, preset buttons, slider, and reset-to-auto.
- `file:src/ui/HUD.ts` (file, 40 links): Draws live cyan camera FOV outline rectangle on the minimap matching active viewW/viewH.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/systems/saveSystem.ts` (file, 29 links): Added exportPortableSaveBundle and importPortableSaveBundle for safe cross-origin save migration with sanitizeSaveData validation
- `file:src/data/enemies.ts` (file, 29 links): Rebalanced mid/late mobs, mini-bosses, and 8 bosses HP/ATK/DEF/BleachShield while keeping null_slime Lv1 fair.
- `file:style.css` (file, 29 links): Styled .pause-camera-box and translucent Pause backdrop for live camera preview with >=12px Be Vietnam Pro font sizes.

## Recent Decisions
- **PIXTEL v4.1.0 Migration off GitHub to Cloudflare Pages and GitLab CI/CD** (`decision:20261205064352-pixtel-v410-migration-off`): Migrated static hosting to https://pixtel.pages.dev/ (with pixtel.gitlab.io backup), replaced GitHub Actions with .gitlab-ci.yml + portable .forgejo/workflows/ci.yml + CLI npm run deploy, deployed pixtel-api v4 CORS, refactored Admin OAuth2 to GitLab/Forgejo, and removed .github/
- **Difficulty Overhaul, 4-Class Burst Smoothing & 4P Co-op Scaling** (`decision:20261205023617-difficulty-overhaul-4class-burst`): Boosted mid/late mob and boss stats/cadence, added Host-authoritative Co-op scaling (3.70x HP / 1.60x ATK in 4P) plus Guest local threat attacks, tiered Boss single-hit caps, and smoothed Knight/Mage AoE while preserving Lv1 town fairness.
- **Port Camera Zoom & Auto-Resolution cleanly onto origin/main** (`decision:20261205015832-port-camera-zoom`): Branched feat/camera-zoom-auto-res from origin/main (110ddc7) and ported only Camera Zoom, Auto-Resolution profiles, Pause Live Preview UI, minimap FOV box, and Suite 38 tests with zero multiplayer/combat/server edits.
- **Unified Merge: 10-Map Portal/Dungeon/NPC Redesign + Phase 3/4/6/7 with Wave 4 UI & Cloud Auth on main** (`decision:20261204155608-unified-merge-10map-portaldungeonnpc`): Merged db12afc into main (ea4c28c) via 4 Swarm workers preserving 10 maps, 8 escalating portal seals, Dungeon Sanctum stat gate, 10 specialist NPCs, Be Vietnam Pro typography, Phase 3/4/6/7 LiveOps/Trade/Guild/Wiki, Wave 4 16-bit UI/27 rigs, Cloud Auth/Chat, and Super Admin OAuth
- **Replace open 4-corner town shortcuts with 10-map sealed progression, Spawn Dungeon stat gate, Anti-Snowball, and 10 regional NPCs** (`decision:20261204125956-replace-open-4corner-town`): Enclosed starter town + outskirts (Lv1-2), 8 escalating PORTAL_UNLOCK_RULES, repeatable town_to_dungeon stat+level gate (Lv>=10, ATK+MAG>=75, DEF>=35, MaxHP>=480), Boss 1-3 tier attenuation + Soft Level-Tier Gear Sync + 18% boss hit cap, and 10 functional regional NPCs.

## Stale Files (Need Re-reading)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:.env.example` (.env.example)
- `file:AGENTS.md` (AGENTS.md)
- `file:GEMINI.md` (GEMINI.md)
- `file:docs/MAILBOX_AND_ADMIN.md` (docs/MAILBOX_AND_ADMIN.md)
- `file:docs/OPERATIONS.md` (docs/OPERATIONS.md)
- `file:docs/PROGRESS.md` (docs/PROGRESS.md)
- `file:docs/QA_PERFORMANCE_SECURITY_REPORT.md` (docs/QA_PERFORMANCE_SECURITY_REPORT.md)
- `file:docs/WIKI_ARCHITECTURE.md` (docs/WIKI_ARCHITECTURE.md)
- `file:docs/wiki-guides/faq.md` (docs/wiki-guides/faq.md)
- `file:index.html` (index.html)
- `file:package.json` (package.json)
- `file:public/data/wiki-changelog.json` (public/data/wiki-changelog.json)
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
- `file:src/net/accountClient.ts` (src/net/accountClient.ts)
- `file:src/net/coopClient.ts` (src/net/coopClient.ts)
- `file:src/net/mailboxTypes.ts` (src/net/mailboxTypes.ts)
- `file:src/ui/CoopModal.ts` (src/ui/CoopModal.ts)
- `file:src/wiki/guidesData.ts` (src/wiki/guidesData.ts)
- `file:src/wiki/wikiLinks.ts` (src/wiki/wikiLinks.ts)
- `file:src/wiki/wikiRouter.ts` (src/wiki/wikiRouter.ts)
- `file:supabase/config.toml` (supabase/config.toml)
- `file:tests/authTests.ts` (tests/authTests.ts)
- `file:tests/batchProductionTests.ts` (tests/batchProductionTests.ts)
- `file:tests/featureTests.ts` (tests/featureTests.ts)
- `file:tests/phase6GuidesTests.ts` (tests/phase6GuidesTests.ts)
- `file:tests/phase6LiveSeoTests.ts` (tests/phase6LiveSeoTests.ts)
- `file:tests/phase6WikiTests.ts` (tests/phase6WikiTests.ts)
- `file:wiki/index.html` (wiki/index.html)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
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
- `file:scripts/build_digits_font.py` (scripts/build_digits_font.py)
- `file:scripts/build_rigged_enemies.ts` (scripts/build_rigged_enemies.ts)
