# Project Brain Index
*Generated: 2026-12-03T03:32:50.517589+00:00*

## Description
> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện

## Main Modules
- **src/** (206 files)
- **.agents/** (38 files)
- **public/** (38 files)
- **(root)/** (18 files)
- **scripts/** (14 files)

## Central Nodes
- `file:src/game.ts` (file, 109 links): Added optimistic reconciliation, applyAuthoritativeInventory, chunked 1.5s reward accumulator, grantGold, and wired gameplay authoritative actions.
- `file:tests/featureTests.ts` (file, 70 links): Added Suite 34 testing real PixTelOpenWorldGame clients end-to-end against startCoopServer (join hydrate, presence, reward accumulator, UID convergence, rejection rehydrate, server forge RNG, map isolation, disconnect flush) and stabilized Suite 33 auto-save timing.
- `file:DEV_LOG.md` (file, 39 links): Recorded full multiplayer branch verification, Suite 34 E2E coverage, Vite/server builds, and live 2-client server smoke results.
- `decision:20261201053853-use-supabase-auth-and` (decision, 37 links): Replace local JSON/scrypt account creation with Supabase Auth, retain unique usernames in profiles, and require old users to register again while importing existing browser-local saves. Server REST validates Supabase access tokens and accesses player saves through an adapter.
- `file:src/ui/ForgeModal.ts` (file, 24 links): Wired server-authoritative async enhance/infuse/craft when online and disabled Random Forge and Fate Die reroll online.
- `decision:20261126160929-pixtel-v33-hybrid-retro` (decision, 23 links): Built scripts/convert_sfx.py (22050Hz Mono -3dBFS dual .ogg/.mp3 64kbps + CC0 seed bank), upgraded ChiptuneSynth with 0ms Web Audio procedural 4-Class/9-Element/Reaction/NPC-voice synths + async AudioBuffer loader with zero-lag fallback + mobile auto-unlock/polyphony cap + localS
- `file:src/ui/InventoryModal.ts` (file, 22 links): Wired equip, unequip, dismantle, single/multi/auto-sweep shop_sell, and buy_backpack to sendAuthoritativeAction.
- `file:src/net/protocol.ts` (file, 18 links): Extended AuthoritativeAction union with dismantle, stash, consumable, respec, backpack actions and optional itemUid on pickup_loot/shop_buy.
- `decision:20261129140926-add-secure-player-accounts` (decision, 18 links): Implement account registration and login through the existing server using unique normalized usernames, salted scrypt password hashes, expiring bearer sessions, and account-scoped local saves; never persist passwords in the browser. Reduce footstep level and cadence at its source
- `file:src/ui/DialogueModal.ts` (file, 16 links): Wired buy_backpack, shop_buy with itemUid, and quest turn-in grantGold/pickup_loot to authoritative server actions.

## Recent Decisions
- **Optimistic client + server mirror reconciliation for authoritative actions** (`decision:20261202155826-optimistic-client-server`): Client runs optimistic local updates and flushes bounded reward_combat batches every 1.5s and before actions/map changes; gateway_action_result re-hydrates inventory/profile only on server rejection (ok:false), while ForgeModal enhance/infuse/craft awaits server RNG directly when
- **Add telegraphed elite counters and interrupt windows** (`decision:20261201085502-add-telegraphed-elite-counters`): Elite/Boss counter pressure is telegraphed and can be interrupted by charged attacks, weapon skills, or elemental reactions; attack style distinguishes light, heavy, and skill guard interactions while syncing counter state over Co-op.
- **Allocate Gateway map instances on the server** (`decision:20261201085010-allocate-gateway-map-instances`): The Gateway assigns stable map instances with a 20-player limit and scopes presence/area chat to server, map, and instance; WebSocket protocol v2 prevents older clients from silently misrouting.
- **Gate map travel by saved discovery** (`decision:20261201084414-gate-map-travel-by`): Add optional sanitized discoveredMapIds progress and expose only visited maps for fast travel; require map entry level and activated local waypoints for waypoint destinations.
- **Add expansion boss and waypoint runtime** (`decision:20261201083446-add-expansion-boss-and`): Reuse existing boss definitions and assets for expansion encounters, save local waypoint unlocks by MapId, and combine map safety metadata with spatial Town classification to avoid globally disabling combat.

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
