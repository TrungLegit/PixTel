# PixTel Phase Completion Progress

Work order: Phase 4 → Phase 3 → Phase 7 → Phase 6. Existing Phase 1, 2, and 5 systems must remain compatible.

## Phase 4 — Maps and map-scoped drops

- [x] Audit existing registry, world data, portal flow, save migration, Gateway presence, and loot authority; record gaps.
- [x] Define canonical map metadata and asset-source/fallback documentation for the hub, five existing regions, and at least three new regions.
- [x] Generate deterministic 160×160 terrain layouts for expansion maps with clear spawn, portal, waypoint, mine, and chest routes.
- [x] Add map-specific procedural palettes and connect standalone layouts to `WorldMap` and the renderer.
- [x] Persist a validated MapId in saves and keep legacy migration routed to Town.
- [x] Switch the active WorldMap and player location through bidirectional portals, with loading effects and level warnings.
- [x] Load map-scoped enemy camps, mines, chests, and per-map chest save state for expansion maps.
- [x] Apply map enemy-level bands and map-local respawn points on expansion maps.
- [x] Add expansion boss encounters, Town safe-zone enforcement, and persistent map-local waypoint activation/respawn.
- [x] Add the [M] map catalog with persisted discovery, level-gated map fast travel, waypoint travel, and touch-friendly controls.
- [x] Enforce map-scoped multiplayer instances, visibility, capacity splitting, and authoritative presence updates.
- [x] Complete map × source loot tables for enemies, bosses, chests, and mines, including conditions, quality weights, exclusive drops, luck, pity, and per-player instanced rolls.
- [x] Export validated drop data for the Wiki and add tier balance documentation.
- [x] Complete legacy-save migration to Town while preserving player progress.
- [x] Add focused migration, portal/level, instance, and 100k-roll probability tests.

## Phase 3 — Trading and guilds

- [x] Audit inventory, currency, proximity/combat state, multiplayer protocol, chat, persistence, and existing UI.
- [x] Add persistent trade/guild data schema and transactional, idempotent server-side escrow operations.
- [x] Implement nearby/non-combat trade invitations, item/currency offers, lock/confirm flow, cancellation, reconnect recovery, and complete item inspection.
- [x] Enforce tradable/bound rules, minimum levels, race safety, and trade audit logs.
- [x] Implement guild creation, unique names, fee/level requirements, tags, roles, and explicit role permissions.
- [x] Implement guild invite/apply/approval/kick/leave/disband/transfer, search, level/contribution/buffs, notifications, and logs.
- [x] Implement guild vault with role withdrawal limits and auditable transactions.
- [x] Implement daily/weekly guild missions, rankings, and Guild chat integration.
- [x] Add responsive 16-bit G-key guild UI with Members/Vault/Missions/Log/Settings tabs and trade UI.
- [x] Add focused dupe, cancellation, reconnect, permission, and concurrent-request tests.

## Phase 7 — Events, attendance, and gift codes

- [x] Audit account creation timestamps, inventory capacity, mailbox, server time, persistence, and admin/auth patterns.
- [x] Add persistent mailbox messages/rewards with expiry, read state, atomic claims, and full-inventory retention.
- [x] Implement UTC+7 seven-day beginner attendance, increasing class-aware rewards, catch-up claims, and unique claim constraints.
- [x] Add login attendance calendar and HUD entry point.
- [x] Implement event definitions, server-counted real-action tasks, event currency, milestone rewards, limited-use event shop, and event-only items.
- [x] Add authenticated JSON-based event administration and a complete sample event.
- [x] Implement rate-limited gift-code redemption, eligibility/expiry/redemption constraints, audit logs, clear errors, and mailbox rewards.
- [x] Add authenticated gift-code bulk create/export/disable administration.
- [x] Add focused duplicate-claim, clock tampering, concurrency, exhausted-code, and full-inventory tests.
- [x] Document operational setup and update the main README and development log.

## Phase 6 — Wiki

- [x] Audit existing data sources, build/deploy pipeline, API routes, and existing site navigation.
- [x] Build responsive 16-bit `/wiki` shell with client-side search, sidebar, spoiler controls, and static-host hash routing (`pixtel.pages.dev` & `pixtel.gitlab.io`).
- [x] Generate item, enemy/boss, map/drop, class/skill, element/reaction, forge-matrix, quest, and lore pages from source data.
- [x] Add authored Markdown guides for the first seven days, tips, class builds, trade/guild/chat, FAQ, and community rules.
- [x] Add Code, Changelog, live Events, and API-backed Leaderboard pages.
- [x] Add in-game Wiki deep links, SEO metadata, and Cloudflare Pages + GitLab CI/CD build/deployment support (`npm run deploy`).
- [x] Add Wiki build/content tests and contributing documentation.
- [x] Run final `npm run typecheck`, `npm test`, `npm run build`, and secret scan; review changed-file scope.
