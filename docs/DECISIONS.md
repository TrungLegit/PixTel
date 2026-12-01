# Design Decisions

## 2026-12-01 — Allocate authoritative Gateway map instances

- **Decision:** The server assigns each Gateway session to a stable `<mapId>:<index>` instance, caps each map instance at 20 players, and scopes presence and Area chat/history to that server/map/instance. Clients may request a map but cannot choose an instance.
- **Reason:** The public Gateway is presence/chat infrastructure rather than a world simulation host. Server-owned grouping prevents clients in parallel copies of the same map from seeing each other, while retaining the existing 50-player server limit and enabling the expanded MapId catalog.
- **Protocol:** Bump the WebSocket protocol to version 2 so older clients fail compatibility checks instead of silently ignoring instance routing.
- **Verification:** Integration tests connect 50 players, verify no instance exceeds 20, and confirm same-map cross-instance presence and Area chat are isolated.
- **Supersedes:** 2026-12-01 — Keep expansion IDs out of shared Gateway presence; 2026-12-01 — Enable tested single-player expansion travel, keep Gateway access closed.

## 2026-12-01 — Persist map discovery and gate fast travel

- **Decision:** Store discovered MapIds as an optional sanitized save field, discover maps when the player enters them, and allow the [M] catalog to fast-travel only to discovered maps that meet their level requirement. Keep local expansion waypoint unlocks separate from the legacy restoration waypoint set.
- **Reason:** The map catalog can show locked destinations without granting access to unvisited content, while map and waypoint progress survive reloads without changing existing save versions. Map-level travel routes to an unlocked local waypoint or the map's entry point, while direct waypoint travel remains tied to activation state.
- **Verification:** Tested locked-map rejection, portal discovery, persisted MapIds and waypoint progress, and fast travel back to an explored expansion map; the in-browser [M] catalog displays tiers, levels, discovery state, and touch-sized controls.

## 2026-12-01 — Reuse established bosses and isolate expansion waypoint progress

- **Decision:** Expansion maps spawn configured existing boss archetypes, suppress respawn after defeat, and save local waypoint unlocks separately by MapId. Town safety is enabled only where the existing world classifier identifies the Town biome.
- **Reason:** Reusing shipped bosses and sprites delivers real encounters without placeholder enemy implementations or new asset dependencies. Per-map waypoint progress avoids inflating legacy restoration achievements, while the spatial Town check preserves combat in other parts of the legacy world.
- **Verification:** Expansion spawns include a boss, local waypoint activation becomes the respawn point and persists in save data, and the map safe-zone guard prevents hostile damage; `npm run typecheck` and `npm test` pass.

## 2026-12-01 — Keep biome and runtime map identity separate

- **Decision:** Preserve `BiomeId` for terrain, enemy tuning, and existing content references; add a separate `MapId` for travel, persistence, instances, and map-scoped drops.
- **Reason:** The current 160×160 world derives biome at each coordinate, while combat, resource, quest, and visual systems already consume `BiomeId`. Reusing that type for new standalone maps would conflate two different concepts and make the requested split prone to breaking existing saves and gameplay. A distinct runtime map identity allows each legacy biome region to be moved into a dedicated map incrementally while retaining compatibility.
- **Current gap confirmed:** Single-player expansion portal travel, map-local camps/mines/chests, and respawn now work. Gateway presence and Area chat now use server-assigned instances, but legacy regions still share one solo world and Gateway does not simulate authoritative world state. Map-scoped multi-source drops, source conditions, quality weights, luck, and pity remain open.
- **Verification baseline:** `npm run typecheck` and `npm test` pass (30/30 feature suites).

## 2026-12-01 — Keep expansion IDs out of shared Gateway presence

- **Decision:** Keep expansion MapIds out of Gateway presence until instance-aware multiplayer visibility and capacity splitting are implemented.
- **Reason:** Solo travel now loads the expansion layout and local content, but the Gateway can only identify a player by legacy MapId. Admitting the new IDs would misrepresent shared presence and make players in different instances appear to share a map.
- **Status:** Superseded by the 2026-12-01 authoritative Gateway map-instance decision above.

## 2026-12-01 — Generate expansion terrain separately from the legacy world

- **Decision:** Keep the new deterministic terrain generator independent from the current `WorldMap` until save, rendering, and spawner integration can switch map state atomically.
- **Reason:** Existing gameplay assumes one coordinate space for quests, NPCs, camps, restoration, and respawn. A separately testable layout generator provides real terrain data without silently moving those systems or invalidating legacy coordinates.
- **Status:** Initial rollout decision; single-player integration is now implemented by swapping between standalone expansion instances and the legacy world.

## 2026-12-01 — Reuse the pixel tile pipeline for procedural expansion palettes

- **Decision:** Define map-specific palette overrides in the map catalog and build their tile atlases with the existing pixel sprite generator.
- **Reason:** This provides distinct, deterministic 16-bit surfaces without adding binary assets or a new renderer. The existing seamless world keeps its original biome atlases, and the standalone expansion worlds select their generated atlas by MapId.

## 2026-12-01 — Add MapId to saves without changing the save version

- **Decision:** Store an optional validated `mapId` on the existing save envelope and retain the current V2-to-V3 migration path.
- **Reason:** This is an additive field and does not change item/player payload semantics; keeping the field optional lets existing V3 cloud and local saves remain readable. V2 migration continues to send characters to Town and preserve progression.

## 2026-12-01 — Enable tested single-player expansion travel, keep Gateway access closed

- **Decision:** Route expansion portals into isolated `WorldMap` instances and load their local enemies, mines, chests, and respawn points. Keep expansion MapIds out of shared Gateway presence until instance-aware multiplayer and visibility are implemented.
- **Reason:** Each expansion now has an executable solo path and a return portal, so it no longer needs to remain hidden from local gameplay. The Gateway still accepts only legacy map IDs; advertising an expansion there would incorrectly merge different worlds and expose cross-map players.
- **Supersedes:** The earlier decision to keep all expansion catalog entries out of live travel; that restriction now applies only to Gateway/multiplayer exposure.
- **Status:** The Gateway restriction is superseded by the 2026-12-01 authoritative Gateway map-instance decision above.
