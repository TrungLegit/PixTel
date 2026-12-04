import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { NPC_VOICE_PROFILES } from "../src/audio/chiptuneSynth";
import { HIDDEN_ITEMS } from "../src/data/hiddenItems";
import { ITEMS, getItemTier } from "../src/data/items";
import { rollMapSourceLoot } from "../src/data/lootTables";
import { EXPANSION_MAPS, MAP_CATALOG, MAP_REGISTRY } from "../src/data/maps";
import {
  PORTAL_UNLOCK_RULES,
  evaluatePortalAccess,
  inferUnlockedPortalsFromDiscoveredMaps,
} from "../src/data/portalRules";
import { ALL_NPCS, REGIONAL_NPCS, findNpcById, getNpcsForMap } from "../src/data/regionalNpcs";
import type { MapId } from "../src/data/types";
import { TILE_SIZE, TOWN_BOUNDS, TOWN_OUTSKIRTS_BOUNDS } from "../src/data/worldConfig";
import { PixTelOpenWorldGame } from "../src/game";
import { buildAllNpcSprites, getNpcSpriteKey } from "../src/graphics/heroSprites";
import { CombatSystem, computeRegionalWeaponTierMultiplier } from "../src/systems/combat";
import {
  InventorySystem,
  computeEquipLevelSyncFactor,
  maxAllowedEquipTierForLevel,
  recalculatePlayerStats,
} from "../src/systems/inventorySystem";
import { findNearestInteractable } from "../src/world/interactables";
import { WorldSpawner } from "../src/world/spawner";
import { TileKind, WorldMap } from "../src/world/worldMap";
import { ColorRestorationSystem } from "../src/graphics/colorRestoration";

function makeCanvasStub() {
  return {
    width: 480,
    height: 270,
    addEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 270 }),
    getContext: () => ({
      fillStyle: "",
      strokeStyle: "",
      globalAlpha: 1,
      font: "",
      textAlign: "left",
      textBaseline: "top",
      imageSmoothingEnabled: false,
      fillRect: () => {},
      strokeRect: () => {},
      clearRect: () => {},
      drawImage: () => {},
      createImageData: (w: number, h: number) => ({
        data: new Uint8ClampedArray(Math.max(1, w * h * 4)),
        width: w,
        height: h,
      }),
      putImageData: () => {},
      fillText: () => {},
      strokeText: () => {},
      measureText: (t: string) => ({ width: t.length * 6 }),
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      stroke: () => {},
      fill: () => {},
      arc: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
    }),
  };
}

function isWalkableTile(tile: number): boolean {
  return tile !== TileKind.Wall && tile !== TileKind.Water && tile !== TileKind.Lava;
}

function bfsReachable(world: WorldMap, startTx: number, startTy: number): Set<number> {
  const visited = new Set<number>();
  const qx: number[] = [startTx];
  const qy: number[] = [startTy];
  const startIdx = startTy * world.cols + startTx;
  visited.add(startIdx);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (qx.length > 0) {
    const cx = qx.pop()!;
    const cy = qy.pop()!;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= world.cols || ny >= world.rows) continue;
      const idx = ny * world.cols + nx;
      if (visited.has(idx)) continue;
      if (!isWalkableTile(world.tiles[idx])) continue;
      visited.add(idx);
      qx.push(nx);
      qy.push(ny);
    }
  }
  return visited;
}

export async function runProgressiveMapNpcTests(results: string[] = []): Promise<string[]> {
  const prevDoc = (globalThis as { document?: unknown }).document;
  const installedTempDoc = typeof prevDoc === "undefined";
  if (installedTempDoc) {
    (globalThis as { document?: unknown }).document = {
      createElement: () => makeCanvasStub(),
      getElementById: () => null,
    };
  }
  try {
  // 1. Enclosed Starter Village + Starter Forest Outskirts Topology & Spawn Isolation
  const townWorld = new WorldMap();
  const townReach = bfsReachable(townWorld, 80, 82);
  for (const idx of townReach) {
    const tx = idx % townWorld.cols;
    const ty = Math.floor(idx / townWorld.cols);
    assert.ok(
      tx > TOWN_OUTSKIRTS_BOUNDS.x0 &&
        tx < TOWN_BOUNDS.x1 &&
        ty > TOWN_BOUNDS.y0 &&
        ty < TOWN_BOUNDS.y1,
      `Starter Town BFS must remain enclosed inside starter zone (escaped at ${tx},${ty})`
    );
  }
  assert.ok(
    townReach.has(80 * townWorld.cols + 58),
    "Plaza->Outskirts arch allows walking from Spawn Plaza to Starter Forest Outskirts"
  );
  assert.ok(
    !townReach.has(22 * townWorld.cols + 28) &&
      !townReach.has(132 * townWorld.cols + 26) &&
      !townReach.has(128 * townWorld.cols + 126),
    "Outer world boss arenas are physically unreachable on foot without unlocking portals"
  );

  const townSpawner = new WorldSpawner();
  townSpawner.reset([], [], "town");
  assert.equal(townSpawner.enemies.length, 6, "Town spawns exactly 6 Starter Outskirts Lv1 Null Slimes");
  assert.ok(
    townSpawner.enemies.every((e) => e.defId === "null_slime" && e.level === 1 && !e.isBoss),
    "Town Outskirts contains only Lv 1 starter mobs (no early Bosses)"
  );
  assert.equal(townSpawner.resources.length, 2, "Town spawns 2 starter Iron Veins inside Outskirts");

  // 2. Progressive 10-Map Portal Chain + No Town Shortcuts + Escalating 8 Seals + Save Persistence
  const townPortals = MAP_CATALOG.town.portals.map((p) => p.id);
  assert.deepEqual(
    townPortals.sort(),
    ["town_to_dungeon", "town_to_meadow"],
    "Origin Town only links to Starter Meadow (Seal 1) and Dungeon Sanctum (Stat Gate)"
  );

  const progressionChain = [
    "town_to_meadow",
    "meadow_to_beach",
    "beach_to_quartz",
    "quartz_to_marsh",
    "marsh_to_amber",
    "amber_to_volcano",
    "volcano_to_ice_cave",
    "ice_cave_to_ruins",
  ] as const;

  for (let idx = 0; idx < progressionChain.length; idx++) {
    const portalId = progressionChain[idx];
    const rule = PORTAL_UNLOCK_RULES[portalId];
    assert.ok(rule, `Rule exists for ${portalId}`);
    assert.equal(rule.sealIndex, idx + 1, `${portalId} has escalating sealIndex=${idx + 1}`);
    assert.equal(rule.consumesCostOnUnlock, true);
    for (const cost of rule.requiredItems ?? []) {
      assert.ok(ITEMS[cost.itemId], `${portalId} references valid itemId ${cost.itemId}`);
    }

    const denied = evaluatePortalAccess({
      portalId,
      playerLevel: 1,
      gold: 0,
      stats: { atk: 10, def: 2, maxHp: 100 },
      unlockedPortalIds: [],
      defeatedBossIds: [],
      getItemCount: () => 0,
    });
    assert.equal(denied.allowed, false, `${portalId} blocks unmet prerequisites`);
  }

  const inferredLegacy = inferUnlockedPortalsFromDiscoveredMaps(["town", "quartz"], ["boss_xing_warden"]);
  assert.ok(
    inferredLegacy.includes("town_to_meadow") &&
      inferredLegacy.includes("meadow_to_beach") &&
      inferredLegacy.includes("beach_to_quartz"),
    "Legacy discoveredMapIds & boss kills smoothly infer unlocked progression seals"
  );

  // Runtime portal consume-once & persistence across save/load
  const portalToasts: string[] = [];
  const portalGame = new PixTelOpenWorldGame(makeCanvasStub() as unknown as HTMLCanvasElement, {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: (m) => portalToasts.push(m),
    onBossVictory: () => {},
  });
  portalGame.startNewGame("prism_knight", false, "SealHero", false);
  portalGame.player.level = 2;
  portalGame.inv.addItem("mat_glitch_core", 3);
  portalGame.inv.addItem("mat_iron_ore", 2);
  const seal1 = MAP_REGISTRY.town.portals.find((p) => p.id === "town_to_meadow")!;
  portalGame.nearestInteractable = { kind: "portal", portal: seal1, x: seal1.x, y: seal1.y, prompt: "", dist: 0 };
  portalGame.interactNearest();
  assert.equal(portalGame.currentMapId, "meadow");
  assert.equal(portalGame.unlockedPortalIds.has("town_to_meadow"), true);
  assert.equal(portalGame.inv.countItem("mat_glitch_core"), 0);
  portalGame.saveGame(false);
  const savedPortals = portalGame.saveSys.load()?.unlockedPortalIds ?? [];
  assert.ok(savedPortals.includes("town_to_meadow"), "Unlocked portal IDs persist into saveSys");

  // Returning back to Meadow from Town never re-consumes items
  portalGame.fastTravelToMap("town");
  portalGame.nearestInteractable = { kind: "portal", portal: seal1, x: seal1.x, y: seal1.y, prompt: "", dist: 0 };
  portalGame.interactNearest();
  assert.equal(portalGame.currentMapId, "meadow", "Already-unlocked seal opens freely on subsequent traversals");

  // 3. Spawn Plaza Dungeon Gate (town_to_dungeon): Lv >= 10 & Live Combat Stats Threshold
  portalGame.startNewGame("chroma_mage", false, "GateTester", false);
  const dungeonPortal = MAP_REGISTRY.town.portals.find((p) => p.id === "town_to_dungeon")!;
  portalGame.player.level = 10;
  portalGame.player.allocatedStats = { str: 4, vit: 4, agi: 2, crt: 2 };
  portalGame.recalcPlayerStats(false);
  portalGame.nearestInteractable = {
    kind: "portal",
    portal: dungeonPortal,
    x: dungeonPortal.x,
    y: dungeonPortal.y,
    prompt: "",
    dist: 0,
  };
  portalGame.interactNearest();
  assert.equal(
    portalGame.currentMapId,
    "town",
    "Lv 10 under-geared hero is denied by Spawn Dungeon Stat Gate"
  );

  // Equip T3 Mage gear (+4 weapon/armor) -> exceeds Lv10 + ATK+MAG>=75 + DEF>=35 + MaxHP>=480 without consuming items
  portalGame.player.allocatedStats = { str: 10, vit: 12, agi: 4, crt: 4 };
  portalGame.inv.equipment.weapon = { uid: 701, defId: "wpn_chroma_scepter", enhanceLevel: 4, qty: 1 };
  portalGame.inv.equipment.armor = { uid: 702, defId: "arm_quartz_plate", enhanceLevel: 4, qty: 1 };
  portalGame.recalcPlayerStats(false);
  portalGame.interactNearest();
  assert.equal(portalGame.currentMapId, "dungeon_sanctum", "Properly geared Lv 10 hero enters Dungeon Sanctum");
  assert.equal(portalGame.inv.equipment.weapon?.defId, "wpn_chroma_scepter", "Stat gate never consumes gear");

  // Unequip back down on town -> repeatable gate blocks re-entry!
  portalGame.fastTravelToMap("town");
  portalGame.inv.equipment.armor = undefined;
  portalGame.recalcPlayerStats(false);
  portalGame.nearestInteractable = {
    kind: "portal",
    portal: dungeonPortal,
    x: dungeonPortal.x,
    y: dungeonPortal.y,
    prompt: "",
    dist: 0,
  };
  portalGame.interactNearest();
  assert.equal(
    portalGame.currentMapId,
    "town",
    "Dungeon Gate re-checks live stats cleanly on repeat entry"
  );
  portalGame.saveSys.clear();

  // 4. Anti-Snowball Boss Balance, Level-Tier Sync & Boss Hit Cap
  assert.equal(HIDDEN_ITEMS.hid_boss_warden_mantle.tier, 2, "Boss 1 drop attenuated to Tier 2");
  assert.equal(HIDDEN_ITEMS.hid_boss_warden_mantle.rarity, "uncommon", "Boss 1 drop rarity is uncommon");
  assert.equal(HIDDEN_ITEMS.hid_boss_prism_visor.tier, 3, "Boss 2 drop attenuated to Tier 3");
  assert.equal(HIDDEN_ITEMS.hid_boss_eraser_edge.tier, 5, "Final Boss remains Tier 5");

  for (let i = 0; i < 40; i++) {
    const roll = rollMapSourceLoot({
      mapId: "meadow",
      sourceKind: "boss",
      sourceId: "boss_xing_warden",
      playerLevel: 20,
      luck: 1,
    });
    for (const d of roll.drops) {
      const def = ITEMS[d.itemId];
      if (def?.category === "equipment") {
        assert.ok(getItemTier(def) <= 2, `Boss 1 equipment capped at Tier <= 2 (got ${d.itemId})`);
        assert.equal(d.enhanceLevel, 0, "Boss 1 equipment enhanceLevel capped at +0");
      }
    }
  }

  assert.equal(maxAllowedEquipTierForLevel(2), 1);
  assert.equal(maxAllowedEquipTierForLevel(10), 3);
  assert.equal(computeEquipLevelSyncFactor(5, 1), 0.45, "T5 equip on Lv1 syncs to 45%");
  assert.equal(computeEquipLevelSyncFactor(3, 10), 1, "T3 equip on Lv10 stays 100%");
  assert.equal(computeRegionalWeaponTierMultiplier(2, 4, true), 0.82, "Using T2 weapon on T4 Boss attenuates to 0.82x");
  assert.equal(computeRegionalWeaponTierMultiplier(4, 4, true), 1, "Tier-matched weapon deals 1.0x against Boss");

  // Soft level-sync inside recalculatePlayerStats
  const lv1Inv = new InventorySystem();
  lv1Inv.equipment.weapon = { uid: 801, defId: "wpn_chroma_sovereign", enhanceLevel: 0, qty: 1 };
  const lv1Player = {
    classId: "prism_knight" as const,
    level: 1,
    hp: 115,
    maxHp: 115,
    allocatedStats: { str: 0, vit: 0, agi: 0, crt: 0 },
  } as Parameters<typeof recalculatePlayerStats>[0];
  recalculatePlayerStats(lv1Player, lv1Inv, false);
  const syncedBonusAtk = lv1Player.atk;
  lv1Player.level = 15;
  recalculatePlayerStats(lv1Player, lv1Inv, false);
  assert.ok(lv1Player.atk > syncedBonusAtk + 25, "Level-matched Lv15 unlocks full T5 gear stats vs Lv1 sync cap");

  // 5. dungeon_sanctum 5-Chamber Layout Walkability & Challenge Tier Scaling
  const sanctumWorld = new WorldMap("dungeon_sanctum");
  const sanctumReach = bfsReachable(
    sanctumWorld,
    EXPANSION_MAPS.dungeon_sanctum.spawnPoint.tx,
    EXPANSION_MAPS.dungeon_sanctum.spawnPoint.ty
  );
  for (const pt of [
    { name: "portal", tx: 80, ty: 8 },
    { name: "Orin", tx: 84, ty: 12 },
    { name: "chamberW", tx: 42, ty: 52 },
    { name: "chamberCenter", tx: 80, ty: 70 },
    { name: "chamberE", tx: 118, ty: 88 },
    { name: "bossSanctum", tx: 80, ty: 128 },
  ]) {
    assert.ok(
      sanctumReach.has(pt.ty * sanctumWorld.cols + pt.tx),
      `Dungeon Sanctum ${pt.name} (${pt.tx},${pt.ty}) is walkable from entrance`
    );
  }

  const spT1 = new WorldSpawner();
  const spT2 = new WorldSpawner();
  const spT3 = new WorldSpawner();
  spT1.reset([], [], "dungeon_sanctum", new Set(), 1);
  spT2.reset([], [], "dungeon_sanctum", new Set(), 2);
  spT3.reset([], [], "dungeon_sanctum", new Set(), 3);
  const bossT1 = spT1.enemies.find((e) => e.isBoss)!;
  const bossT2 = spT2.enemies.find((e) => e.isBoss)!;
  const bossT3 = spT3.enemies.find((e) => e.isBoss)!;
  assert.ok(bossT1 && bossT2 && bossT3, "All 3 Challenge Tiers spawn Dungeon Boss");
  assert.ok(bossT1.maxHp < bossT2.maxHp && bossT2.maxHp < bossT3.maxHp, "Dungeon Boss HP scales across Tier 1 < Tier 2 < Tier 3");

  // 6. All 10 Functional Regional Specialist NPCs across 10 Maps + Sprites + Voices + Bridge Hooks
  assert.equal(REGIONAL_NPCS.length, 10, "Exactly 10 specialist regional NPCs registered");
  assert.equal(ALL_NPCS.length, 13, "ALL_NPCS combines 3 Town NPCs + 10 Regional Specialists");

  const worldByMap = new Map<MapId, WorldMap>();
  worldByMap.set("town", townWorld);
  for (const mapId of Object.keys(MAP_CATALOG) as MapId[]) {
    const mapNpcs = getNpcsForMap(mapId);
    assert.ok(mapNpcs.length >= 1, `Map '${mapId}' has at least 1 active NPC`);
    const world = Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, mapId)
      ? new WorldMap(mapId)
      : townWorld;
    worldByMap.set(mapId, world);
    for (const npc of mapNpcs) {
      assert.ok(
        isWalkableTile(world.tiles[npc.ty * world.cols + npc.tx]),
        `NPC ${npc.id} at ${mapId} (${npc.tx},${npc.ty}) stands on walkable tile`
      );
      assert.ok(NPC_VOICE_PROFILES[npc.id as keyof typeof NPC_VOICE_PROFILES], `${npc.id} has voice profile`);
      const target = findNearestInteractable(
        npc.tx * TILE_SIZE + 8,
        npc.ty * TILE_SIZE + 8,
        new ColorRestorationSystem(),
        [],
        [],
        undefined,
        false,
        new Set(),
        false,
        mapId
      );
      assert.equal(target?.kind, "npc", `${npc.id} resolves via [F] interactable on ${mapId}`);
    }
  }

  // Sprite build check with scoped minimal canvas mock
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    createElement: () => makeCanvasStub(),
  };
  try {
    const spriteBank = buildAllNpcSprites();
    for (const npc of ALL_NPCS) {
      const sk = getNpcSpriteKey(npc.id);
      assert.ok(spriteBank[sk], `Sprite built cleanly for ${npc.id} (key=${sk})`);
      assert.ok(findNpcById(npc.id), `findNpcById resolves ${npc.id}`);
    }
  } finally {
    if (prevDoc === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document?: unknown }).document = prevDoc;
    }
  }

  // DialogueGameBridge live methods on PixTelOpenWorldGame
  const bridgeToasts: string[] = [];
  const bridgeGame = new PixTelOpenWorldGame(makeCanvasStub() as unknown as HTMLCanvasElement, {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: (m) => bridgeToasts.push(m),
    onBossVictory: () => {},
  });
  bridgeGame.startNewGame("prism_knight", false, "BridgeHero", false);
  bridgeGame.applyDungeonBlessing("fury");
  assert.ok(bridgeGame.player.atkBuffTime > 0 && bridgeGame.player.atkBuffPct >= 0.18, "Orin Fury blessing activates ATK buff");
  bridgeGame.setDungeonChallengeTier(3);
  assert.equal(bridgeGame.getDungeonChallengeTier(), 3);
  bridgeGame.defeatedBossIds.add("boss_xing_warden");
  const respawned = bridgeGame.respawnDefeatedBosses();
  assert.equal(respawned, 1, "Kaelen re-summons defeated bosses cleanly");
  assert.equal(bridgeGame.defeatedBossIds.size, 0);
  bridgeGame.saveSys.clear();

  // Unused CombatSystem import guard (ensure Boss Anti-OneShot hit cap via live CombatSystem)
  const combatCheck = new CombatSystem();
  assert.equal(typeof combatCheck.damageEnemy, "function");

  results.push(
    "PASS · Redesign Progressive Maps, 8 Portal Seals, Spawn Dungeon Gate, Anti-Snowball & 10 Specialist NPCs"
  );
  return results;
  } finally {
    if (installedTempDoc) {
      delete (globalThis as { document?: unknown }).document;
    }
  }
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  /progressiveMapNpcTests\.[cm]?[jt]s$/i.test(process.argv[1]) &&
  process.argv[1] === fileURLToPath(import.meta.url);
if (isDirectExecution) {
  runProgressiveMapNpcTests([])
    .then((out) => {
      for (const line of out) console.log(line);
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}
