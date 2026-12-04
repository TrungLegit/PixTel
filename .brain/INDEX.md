# Project Brain Index
*Generated: 2026-12-04T08:44:44.619451+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (221 files)
- **.agents/** (38 files)
- **public/** (38 files)
- **(root)/** (20 files)
- **scripts/** (14 files)

## Central Nodes
- `file:tests/featureTests.ts` (file, 76 links): Register Suite 35 runAuthTestSuite to bring automated suite count to 40/40.
- `file:DEV_LOG.md` (file, 46 links): Updated DEV_LOG.md to PIXTEL v3.9.3 unifying 5b3e1a1 and Cloud Supabase pixtel-api Edge Function auth.
- `decision:20261201053853-use-supabase-auth-and` (decision, 43 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:server/coopServer.ts` (file, 30 links): Add /api/auth/precheck, /api/auth/login, /api/auth/forgot-password, /api/session/claim, /api/session/logout, X-Session-Lease fencing, rate limiters, and session_kicked kick.
- `file:style.css` (file, 28 links): Style expanded player account panel, auxiliary forgot/resend actions, and password recovery form.
- `file:src/systems/saveSystem.ts` (file, 27 links): Add hasGuestProgress, promoteGuestToAccount, isSessionExpiredSaveError, session_expired status and stop retry storms on 401 or 409 SESSION_SUPERSEDED.
- `file:index.html` (file, 24 links): Update home account panel with username+email+password fields, forgot password trigger, resend confirmation button, and recovery password form.
- `file:src/ui/HomeScreen.ts` (file, 24 links): Wire username/email login, mandatory recovery email signup, forgot/reset password UI, Guest-to-Account upgrade, session_expired UX, and Cloud-only mode when WS is unconfigured.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `file:src/net/protocol.ts` (file, 20 links): Add optional sessionLeaseId to gateway_join and session_kicked server message.

## Recent Decisions
- **Unify Admin Backend URL Connector with Cloud Supabase pixtel-api Edge Function** (`decision:20261204084442-unify-admin-backend-url`): Unified origin/main 5b3e1a1 runtime Admin backend override with Supabase Edge Function pixtel-api fallback, account_session_leases, Username+Email+Password registration, Username/Email login, password recovery, and Cloud-only mode when WS is unconfigured.
- **Final Super Admin GitHub OAuth Whitelist** (`decision:20261204074640-final-super-admin-github`): Admin authentication uses server-side GitHub OAuth verified strictly by immutable numeric GitHub User IDs for exactly 3 Super Admins (TrungLegit=152249507, chu0n6-iot=353653686, lukhachyaros=78089650) with equal permissions, explicit username mismatch confirmation, independent SH
- **Implement server-authoritative Mailbox, RBAC Admin Dashboard, and Phase C QA hardening** (`decision:20261204071813-implement-serverauthoritative-mailbox-rbac`): Added PostgreSQL RLS migration + atomic claim_mailbox_reward_tx RPC, server-authoritative Mailbox with full-inventory retention and WS push notifications, isolated /admin.html GameMaster Dashboard with server-enforced Admin/Moderator RBAC and Audit Logs, per-map 16-bit BGM sequen
- **PR 5 Synced 2.5D Ground Teleporter Pads** (`decision:20261204071448-pr-5-synced-25d`): Synced 36x28 2.5D ground teleporter pads and getRenderablePortalsForWorld() into gfx/05-mines-env with live verification confirming zero jump and unobstructed E-W/N-S passage.
- **PR 5 PA1 Mines, Town Notice Board & Env Props** (`decision:20261204065204-pr-5-pa1-mines`): Added 3-stage depleted regenerating craters on resources, sculpted Lore/Trial/Class Altar/Notice Board ([F] opens Journal), upgraded Guardian Statues, and verified zero runtime canvas allocations.

## Stale Files (Need Re-reading)
- `file:.agents/skills/codixel/LICENSE` (.agents/skills/codixel/LICENSE)
- `file:.agents/skills/codixel/SKILL.md` (.agents/skills/codixel/SKILL.md)
- `file:.agents/skills/codixel/core/pixel.js` (.agents/skills/codixel/core/pixel.js)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/LICENSE` (.agents/skills/pixelfx/LICENSE)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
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
