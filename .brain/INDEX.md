# Project Brain Index
*Generated: 2026-12-06T07:18:07.890829+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (287 files)
- **public/** (46 files)
- **.agents/** (38 files)
- **tests/** (34 files)
- **docs/** (33 files)

## Central Nodes
- `file:src/game.ts` (file, 134 links): Added stepCameraZoom, [-]/[=]/[0] zoom hotkeys, canvas wheel zoom, and 560px Co-op patrol sync radius.
- `file:src/vfx/pixelfx/core/index.js` (file, 115 links): Exports clearFrameDirty alongside createFrame, clearFrame, and createFx.
- `file:tests/featureTests.ts` (file, 97 links): Updated Suite 38 camera FOV, handheld profile, and stepCameraZoom assertions.
- `file:src/vfx/vfxManager.ts` (file, 94 links): Eliminated ~2s mobile [E] lag via dedicated back/front GPU surfaces, hasBack skip, sub-rect putImageData, shared FxAtlas, and browser-only idle warmup.
- `file:DEV_LOG.md` (file, 56 links): Added PIXTEL v4.2.2 update log for Mobile UX Overhaul, Zero-Lag [E] VFX, GBA Intro, and Panoramic Camera FOV.
- `file:server/coopServer.ts` (file, 44 links): Defaulted accountVerifier to options.repository when it implements getUserId so standalone InMemory mode works without SUPABASE_URL.
- `file:src/ui/HUD.ts` (file, 42 links): Added collapsible mobile ☰ menu drawer, aggregate badge dot, tap-to-expand hero stats, and dynamic minimap span.
- `decision:20261204083425-phase-3-serverauthoritative-escrow` (decision, 41 links): Implement atomic 2-way escrow trading (offerRevision race guard, 30s grace, crash recovery, WS v3 save_sync), 4-role guilds with shared vault quotas, ISO UTC+7 weekly missions, guild chat, and [G] Guild / [K] Gacha UI split.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:style.css` (file, 30 links): Switched #app-shell, #game-canvas, and .ob-stage-shell to 100dvh/--app-dvh, styled GBA intro bar, and compacted mobile Login & Twin-Stick controls.

## Recent Decisions
- **PIXTEL v4.2.2 Mobile HUD Declutter, Zero-Lag [E] Dirty-Rect VFX, GBA Intro & Expanded Camera FOV** (`decision:20261206071728-pixtel-v422-mobile-hud`): Eliminated ~2s mobile [E] skill lag via separate back/front GPU blit surfaces, hasBack skip, and exact Painter sub-rectangle putImageData uploads; overhauled mobile layout with 100dvh, collapsible 3-col ☰ drawer, slim hero bar, and quick heal potion button; added 4-beat GBA Pokém
- **PIXTEL v4.2.1 Onboarding Integration Hardening and Live Pages Cutover** (`decision:20261205081236-pixtel-v421-onboarding-integration`): Completed 16-bit Onboarding integration (LoginScene, AuthModal, 3-region Character Creation, RenameModal, Save V3 migration, SaveSystemOptions injection, cross-server session & loopback URL guards) and deployed live to https://pixtel.pages.dev/.
- **Onboarding 16-bit Architecture & Cross-Chunk Boundary** (`decision:20261205080004-onboarding-16bit-architecture`): Implemented Onboarding behind ONBOARDING_ENABLED flag (?onboarding=0 fallback), with shared validators decoupled from src/data chunks (nameBank & servers free of cross-chunk runtime imports), scrypt/PBKDF2 dual Local/Remote AuthApi, Save V2->V3 character locking + corrupt backup 
- **PIXTEL v4.1.0 Migration off GitHub to Cloudflare Pages and GitLab CI/CD** (`decision:20261205064352-pixtel-v410-migration-off`): Migrated static hosting to https://pixtel.pages.dev/ (with pixtel.gitlab.io backup), replaced GitHub Actions with .gitlab-ci.yml + portable .forgejo/workflows/ci.yml + CLI npm run deploy, deployed pixtel-api v4 CORS, refactored Admin OAuth2 to GitLab/Forgejo, and removed .github/
- **Difficulty Overhaul, 4-Class Burst Smoothing & 4P Co-op Scaling** (`decision:20261205023617-difficulty-overhaul-4class-burst`): Boosted mid/late mob and boss stats/cadence, added Host-authoritative Co-op scaling (3.70x HP / 1.60x ATK in 4P) plus Guest local threat attacks, tiered Boss single-hit caps, and smoothed Knight/Mage AoE while preserving Lv1 town fairness.

## Stale Files (Need Re-reading)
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
