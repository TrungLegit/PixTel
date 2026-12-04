# Project Brain Index
*Generated: 2026-12-04T09:08:15.540445+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (221 files)
- **.agents/** (38 files)
- **public/** (38 files)
- **(root)/** (20 files)
- **scripts/** (14 files)

## Central Nodes
- `file:src/game.ts` (file, 118 links): Track accountLoggedIn state on PixTelOpenWorldGame for accurate ChatPanel status.
- `file:tests/featureTests.ts` (file, 76 links): Register Suite 35 runAuthTestSuite to bring automated suite count to 40/40.
- `file:DEV_LOG.md` (file, 46 links): Updated DEV_LOG.md to PIXTEL v3.9.4 documenting Cloud Supabase Realtime Chat and ChatPanel fix.
- `decision:20261201053853-use-supabase-auth-and` (decision, 43 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:server/coopServer.ts` (file, 31 links): Add HTTP /api/chat/history and /api/chat/send parity with world 5s cooldown, Vietnamese profanity masking, and WS broadcast bridge.
- `file:style.css` (file, 28 links): Style expanded player account panel, auxiliary forgot/resend actions, and password recovery form.
- `file:src/systems/saveSystem.ts` (file, 27 links): Add hasGuestProgress, promoteGuestToAccount, isSessionExpiredSaveError, session_expired status and stop retry storms on 401 or 409 SESSION_SUPERSEDED.
- `file:src/ui/HomeScreen.ts` (file, 25 links): Set game.accountLoggedIn on login/logout and auto-connect Cloud Gateway immediately on login/session restore when WS is unconfigured.
- `file:index.html` (file, 24 links): Update home account panel with username+email+password fields, forgot password trigger, resend confirmation button, and recovery password form.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS

## Recent Decisions
- **Cloud Supabase Realtime Chat & Presence via pixtel-api + chat_messages** (`decision:20261204090814-cloud-supabase-realtime-chat`): Solved post-login 'cần đăng nhập và kết nối máy chủ' chat block on GitHub Pages by adding public.chat_messages (RLS + Realtime), /api/chat/history and /api/chat/send on pixtel-api v3 and coopServer, Cloud Gateway Mode on GameGatewayClient, and auto-connect in HomeScreen.
- **Unify Admin Backend URL Connector with Cloud Supabase pixtel-api Edge Function** (`decision:20261204084442-unify-admin-backend-url`): Unified origin/main 5b3e1a1 runtime Admin backend override with Supabase Edge Function pixtel-api fallback, account_session_leases, Username+Email+Password registration, Username/Email login, password recovery, and Cloud-only mode when WS is unconfigured.
- **Final Super Admin GitHub OAuth Whitelist** (`decision:20261204074640-final-super-admin-github`): Admin authentication uses server-side GitHub OAuth verified strictly by immutable numeric GitHub User IDs for exactly 3 Super Admins (TrungLegit=152249507, chu0n6-iot=353653686, lukhachyaros=78089650) with equal permissions, explicit username mismatch confirmation, independent SH
- **Implement server-authoritative Mailbox, RBAC Admin Dashboard, and Phase C QA hardening** (`decision:20261204071813-implement-serverauthoritative-mailbox-rbac`): Added PostgreSQL RLS migration + atomic claim_mailbox_reward_tx RPC, server-authoritative Mailbox with full-inventory retention and WS push notifications, isolated /admin.html GameMaster Dashboard with server-enforced Admin/Moderator RBAC and Audit Logs, per-map 16-bit BGM sequen
- **PR 5 Synced 2.5D Ground Teleporter Pads** (`decision:20261204071448-pr-5-synced-25d`): Synced 36x28 2.5D ground teleporter pads and getRenderablePortalsForWorld() into gfx/05-mines-env with live verification confirming zero jump and unobstructed E-W/N-S passage.

## Stale Files (Need Re-reading)
- `file:.agents/skills/codixel/package.json` (.agents/skills/codixel/package.json)
- `file:.agents/skills/pixelfx/SKILL.md` (.agents/skills/pixelfx/SKILL.md)
- `file:.brain/INDEX.md` (.brain/INDEX.md)
- `file:.brain/edges.jsonl` (.brain/edges.jsonl)
- `file:.brain/nodes.jsonl` (.brain/nodes.jsonl)
- `file:preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md` (preview for devs/2026-11-26-v2.7-all-97-base-items-preview.md)
- `file:preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md` (preview for devs/2026-11-26-v3.0-gameplay-ui-preview.md)
- `file:preview for devs/2026-11-26-v3.0-new-items-preview.md` (preview for devs/2026-11-26-v3.0-new-items-preview.md)
- `file:public/data/map-drops.json` (public/data/map-drops.json)
- `file:scripts/build_digits_font.py` (scripts/build_digits_font.py)
- `file:scripts/extract_enemy_sprites.py` (scripts/extract_enemy_sprites.py)
- `file:src/assets/codixel-paperdoll.json` (src/assets/codixel-paperdoll.json)
- `file:src/config/api.ts` (src/config/api.ts)
- `file:src/data/exoticItems.ts` (src/data/exoticItems.ts)
- `file:src/data/gacha.ts` (src/data/gacha.ts)
- `file:src/graphics/enemyAtlas.ts` (src/graphics/enemyAtlas.ts)
- `file:src/graphics/pixelCraft.ts` (src/graphics/pixelCraft.ts)
- `file:src/graphics/tileRenderer.ts` (src/graphics/tileRenderer.ts)
- `file:src/ui/pixelLogo.ts` (src/ui/pixelLogo.ts)
- `file:src/vfx/pixelfx/fx/pixtel/hex-shield.js` (src/vfx/pixelfx/fx/pixtel/hex-shield.js)
- `file:src/vfx/pixelfx/fx/pixtel/leaf-storm.js` (src/vfx/pixelfx/fx/pixtel/leaf-storm.js)
- `file:src/vfx/pixelfx/fx/pixtel/rainbow-burst.js` (src/vfx/pixelfx/fx/pixtel/rainbow-burst.js)
- `file:src/vfx/pixelfx/fx/pixtel/sonic-wave.js` (src/vfx/pixelfx/fx/pixtel/sonic-wave.js)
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
