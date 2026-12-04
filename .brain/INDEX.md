# Project Brain Index
*Generated: 2026-12-04T12:38:12.845335+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (228 files)
- **.agents/** (38 files)
- **public/** (38 files)
- **(root)/** (19 files)
- **scripts/** (15 files)

## Central Nodes
- `file:src/game.ts` (file, 121 links): Fixed Canvas HP/LV/GỤC/co-op nameplate/mapLoadingName text alignment, bounds clamping, and preserved HP bar visuals/bevels.
- `file:tests/featureTests.ts` (file, 79 links): Wired runWave4UiAndRigTests into the master 42-suite automated feature test runner.
- `file:DEV_LOG.md` (file, 45 links): Updated Current Project Stage Snapshot to PIXTEL v4.0 (Wave 4) and prepended newest-first release entry.
- `decision:20261201053853-use-supabase-auth-and` (decision, 38 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/main.ts` (file, 36 links): Imported shared pixelUiKit.css, hudPreGameRedesign.css, and modalsRedesign.css in load order after style.css.
- `file:src/ui/HUD.ts` (file, 35 links): Updated RPG Status Plate, Boss Bar compact title (36 chars), Guide [H] help button, pixel dock/system icons, and keycap indicators.
- `file:style.css` (file, 30 links): Lowered .mobile-rotate-banner z-index below .modal-backdrop while preserving existing combat bar fills and gradients.
- `decision:20261204123709-wave-4-16bit-ui` (decision, 28 links): Redesigned all 9 UI/HUD areas using shared 16-bit pixel primitives (pixelUiKit, dark pixel-scrollbar, zero blur), fixed DOM & font.js Vietnamese diacritic bar overflow, enforced pointer:coarse touch gating with 0px overlaps across 1440x900/844x390/390x844, and rebuilt all 19 mobs
- `file:index.html` (file, 25 links): Applied 16-bit semantic pixel classes and ARIA structure across Areas 1-6 while preserving every DOM ID and listener hook.
- `file:src/ui/HomeScreen.ts` (file, 25 links): Redesigned Bước 1/3 login and hero naming terminal using pixelUiKit icons and keycaps while preserving Supabase auth and cloud save listeners.

## Recent Decisions
- **Wave 4 16-Bit UI Overhaul & 27-Species Skeletal Rigging** (`decision:20261204123709-wave-4-16bit-ui`): Redesigned all 9 UI/HUD areas using shared 16-bit pixel primitives (pixelUiKit, dark pixel-scrollbar, zero blur), fixed DOM & font.js Vietnamese diacritic bar overflow, enforced pointer:coarse touch gating with 0px overlaps across 1440x900/844x390/390x844, and rebuilt all 19 mobs
- **PIXTEL v3.9.3 Full 16-Bug Stabilization and Multi-Device QA** (`decision:20261204095436-pixtel-v393-full-16bug`): Separated 4 unique expansion boss IDs and per-map bossArenas, indexed MAP_ENEMY_DROP_TABLES by MapId, synchronized Co-op mapId Host->Guest, eliminated Mobile Forge collapse & HUD/Chat overlaps (0px overlap across PC/Mobile), added idempotent BGM auto-unlock, SaveSystem pending fl
- **Final Super Admin GitHub OAuth Whitelist** (`decision:20261204074640-final-super-admin-github`): Admin authentication uses server-side GitHub OAuth verified strictly by immutable numeric GitHub User IDs for exactly 3 Super Admins (TrungLegit=152249507, chu0n6-iot=353653686, lukhachyaros=78089650) with equal permissions, explicit username mismatch confirmation, independent SH
- **Implement server-authoritative Mailbox, RBAC Admin Dashboard, and Phase C QA hardening** (`decision:20261204071813-implement-serverauthoritative-mailbox-rbac`): Added PostgreSQL RLS migration + atomic claim_mailbox_reward_tx RPC, server-authoritative Mailbox with full-inventory retention and WS push notifications, isolated /admin.html GameMaster Dashboard with server-enforced Admin/Moderator RBAC and Audit Logs, per-map 16-bit BGM sequen
- **PR 5 Synced 2.5D Ground Teleporter Pads** (`decision:20261204071448-pr-5-synced-25d`): Synced 36x28 2.5D ground teleporter pads and getRenderablePortalsForWorld() into gfx/05-mines-env with live verification confirming zero jump and unobstructed E-W/N-S passage.

## Stale Files (Need Re-reading)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:src/assets/codixel-enemies.json` (src/assets/codixel-enemies.json)
- `file:src/assets/codixel-enemies.png` (src/assets/codixel-enemies.png)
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
