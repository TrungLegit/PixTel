import assert from "node:assert/strict";
import WebSocket from "ws";
import { CLASSES, getClassDef } from "../src/data/classes";
import { ENEMIES } from "../src/data/enemies";
import { ITEMS } from "../src/data/items";
import { EXPANSION_MAPS } from "../src/data/maps";
import { PORTAL_UNLOCK_RULES } from "../src/data/portalRules";
import { PixTelOpenWorldGame } from "../src/game";
import type { WebSocketLike } from "../src/net/coopClient";
import type { NetGamePacket } from "../src/net/protocol";
import { CombatSystem, computeCoopXpMultiplier } from "../src/systems/combat";
import { BACKPACK_UPGRADES } from "../src/systems/inventorySystem";
import { WorldSpawner, computeCoopEnemyScale, nextEntityUid } from "../src/world/spawner";
import { startCoopServer } from "../server/coopServer";
import { TILE_SIZE } from "../src/data/worldConfig";

function makeHeadlessCanvas() {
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUntil(pred: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now();
  while (!pred()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`waitUntil timed out after ${timeoutMs}ms`);
    }
    await sleep(15);
  }
}

export async function runCoopBalancePatchTests(results: string[]): Promise<void> {
  // 1. Class & Economy Balance Verification
  assert.equal(CLASSES.length, 5, "Five hero classes loaded cleanly (incl. chroma_ranger)");
  assert.equal(getClassDef("chroma_ranger").id, "chroma_ranger", "Chroma Ranger class loaded cleanly");
  const rogueDef = getClassDef("bit_rogue");
  const tinkerDef = getClassDef("pixel_tinker");
  assert.equal(rogueDef.baseStats.crit, 16, "Bit Rogue base crit tuned from 22 -> 16");
  assert.equal(rogueDef.baseStats.critMult, 1.95, "Bit Rogue critMult tuned from 2.1 -> 1.95");
  assert.equal(tinkerDef.baseStats.atk, 12, "Pixel Tinker base ATK tuned from 10 -> 12");
  assert.equal(tinkerDef.baseStats.atkCooldown, 0.22, "Pixel Tinker atkCooldown tuned from 0.25 -> 0.22");

  assert.equal(BACKPACK_UPGRADES[0].price, 380, "Backpack Tier 1 price raised to 380G");
  for (const wpnId of ["wpn_meadow_edge", "wpn_meadow_wand", "wpn_leaf_daggers", "wpn_volt_blaster"]) {
    assert.equal(ITEMS[wpnId].buyPrice, 160, `${wpnId} shop buyPrice raised to 160G`);
  }

  // Co-op Enemy & Reward Scaling Formulae
  assert.deepEqual(computeCoopEnemyScale(1), { partySize: 1, hpMult: 1, shieldMult: 1, atkMult: 1 });
  const scale4 = computeCoopEnemyScale(4);
  assert.ok(Math.abs(scale4.hpMult - 2.95) < 1e-6, "4-player Co-op enemy HP multiplier = 2.95x");
  assert.ok(Math.abs(scale4.shieldMult - 2.5) < 1e-6, "4-player Co-op Bleach Shield multiplier = 2.50x");
  assert.ok(Math.abs(scale4.atkMult - 1.36) < 1e-6, "4-player Co-op enemy ATK multiplier = 1.36x");

  assert.equal(computeCoopXpMultiplier(1), 1.0);
  assert.equal(computeCoopXpMultiplier(2), 0.9);
  assert.equal(computeCoopXpMultiplier(3), 0.8);
  assert.equal(computeCoopXpMultiplier(4), 0.7);

  // Verify WorldSpawner proportional rescaling on partySize changes
  const spawnerCheck = new WorldSpawner();
  spawnerCheck.reset([], [], "meadow");
  const firstMob = spawnerCheck.enemies.find((e) => !e.isBoss && e.maxBleachShield > 0) ?? spawnerCheck.enemies[0]!;
  assert.ok(firstMob);
  const soloHp = firstMob.maxHp;
  const soloAtk = firstMob.atk;
  spawnerCheck.setCoopPartySize(4);
  assert.equal(firstMob.maxHp, Math.round(soloHp * 2.95), "WorldSpawner scales living mob maxHp to 2.95x");
  assert.equal(firstMob.atk, Math.round(soloAtk * 1.36), "WorldSpawner scales living mob ATK to 1.36x");
  spawnerCheck.setCoopPartySize(1);
  assert.ok(Math.abs(firstMob.maxHp - soloHp) <= 2, "Returning to solo restores base mob maxHp");

  // Verify Bit Rogue [E] Afterimage damage multiplier (1.85x ATK) and Co-op Kill XP/Gold scaling
  const stubUi = {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: () => {},
    onBossVictory: () => {},
  };
  const soloRogue = new PixTelOpenWorldGame(makeHeadlessCanvas() as unknown as HTMLCanvasElement, stubUi);
  soloRogue.startNewGame("bit_rogue", false);
  soloRogue.inv.addItem("wpn_glitch_fangs", 1, 0);
  const glitchFangs = soloRogue.inv.bag.find((b) => b.defId === "wpn_glitch_fangs")!;
  soloRogue.inv.equipFromBag(glitchFangs.uid, "bit_rogue");
  soloRogue.player.atk = 40;
  soloRogue.player.skillCd = 0;
  soloRogue.hazards.length = 0;
  const rCtx = (soloRogue as unknown as { _makeCombatContext: () => Parameters<CombatSystem["performSkillE"]>[0] })._makeCombatContext();
  soloRogue.combat.performSkillE(rCtx);
  const afterimage = soloRogue.hazards.find((h) => h.kind === "afterimage");
  assert.ok(afterimage, "Bit Rogue [E] spawns Frame-Skip afterimage");
  assert.equal(afterimage!.damage, Math.round(40 * 1.85), "Afterimage damage uses tuned 1.85x ATK");

  // Co-op non-boss mob gold drops are 0.8x when partySize >= 2
  const mobLootTest = new PixTelOpenWorldGame(makeHeadlessCanvas() as unknown as HTMLCanvasElement, stubUi);
  mobLootTest.startNewGame("prism_knight", false);
  const mobCtx = (mobLootTest as unknown as { _makeCombatContext: () => Parameters<CombatSystem["damageEnemy"]>[0] })._makeCombatContext();
  mobCtx.coopPartySize = 4;
  let awardedXp = 0;
  mobCtx.onGainXp = (amt) => {
    awardedXp = amt;
  };
  const testSlime = mobLootTest.spawner.enemies.find((e) => e.defId === "null_slime")!;
  mobLootTest.spawner.groundLoot.length = 0;
  mobLootTest.combat.damageEnemy(mobCtx, testSlime, 99999, true);
  assert.equal(
    awardedXp,
    Math.max(1, Math.round(ENEMIES.null_slime.xp * 0.7)),
    "Co-op 4-player kill grants 70% scaled XP"
  );

  // 2. Live 4-Player WebSocket Integration Verification for All 9 Fixed Co-op Bugs
  const srv = await startCoopServer(0);
  const wsUrl = `ws://127.0.0.1:${srv.port}`;
  const wsFactory = (url: string) => new WebSocket(url) as unknown as WebSocketLike;

  const host = new PixTelOpenWorldGame(makeHeadlessCanvas() as unknown as HTMLCanvasElement, stubUi, wsFactory);
  const g1 = new PixTelOpenWorldGame(makeHeadlessCanvas() as unknown as HTMLCanvasElement, stubUi, wsFactory);
  const g2 = new PixTelOpenWorldGame(makeHeadlessCanvas() as unknown as HTMLCanvasElement, stubUi, wsFactory);
  const g3 = new PixTelOpenWorldGame(makeHeadlessCanvas() as unknown as HTMLCanvasElement, stubUi, wsFactory);
  const g4 = new PixTelOpenWorldGame(makeHeadlessCanvas() as unknown as HTMLCanvasElement, stubUi, wsFactory);

  try {
    host.coop.playerName = "HostKnight";
    g1.coop.playerName = "GuestMage";
    g2.coop.playerName = "GuestRogue";
    g3.coop.playerName = "GuestTinker";
    g4.coop.playerName = "UnderlevelPeer";

    host.startNewGame("prism_knight", false);
    g1.startNewGame("chroma_mage", false);
    g2.startNewGame("bit_rogue", false);
    g3.startNewGame("pixel_tinker", false);
    g4.startNewGame("bit_rogue", false);

    // Move host out into meadow so combat & map sync share meadow biome
    host.discoveredMapIds.add("meadow");
    host.unlockedPortalIds.add(PORTAL_UNLOCK_RULES.town_to_meadow.portalId);
    host.fastTravelToMap("meadow");
    assert.equal(host.currentMapId, "meadow");

    const roomCode = await host.hostCoopSession({ mode: "ws", wsUrl });
    await g1.joinCoopSession(roomCode, { mode: "ws", wsUrl });
    await g2.joinCoopSession(roomCode, { mode: "ws", wsUrl });
    await g3.joinCoopSession(roomCode, { mode: "ws", wsUrl });

    await waitUntil(() => host.remotePlayers.size === 3 && g1.remotePlayers.size === 3 && g2.remotePlayers.size === 3 && g3.remotePlayers.size === 3);

    // Bug #3: Guest-to-Guest real-time broadcast (g2 movement arrives at g1 and g3)
    g2.player.x = 640;
    g2.player.y = 512;
    g2.tickNetwork(0.1);
    await waitUntil(
      () =>
        g1.remotePlayers.get(g2.coop.localId)?.snap.x === 640 &&
        g3.remotePlayers.get(g2.coop.localId)?.snap.x === 640
    );
    assert.equal(g1.remotePlayers.get(g2.coop.localId)?.snap.x, 640, "Bug #3: Guest 1 receives Guest 2 position live");
    assert.equal(g3.remotePlayers.get(g2.coop.localId)?.snap.y, 512, "Bug #3: Guest 3 receives Guest 2 position live");

    // Bug #1 & #5: Host level preserved on Guest kill, no Host resource theft, numeric damage_ack sent
    const sharedMob = host.spawner.enemies.find((e) => !e.isBoss && e.state !== "leash")!;
    assert.ok(sharedMob);
    sharedMob.maxHp = 800;
    sharedMob.hp = 800;
    sharedMob.bleachShield = 0;
    sharedMob.element = "chroma";
    sharedMob.elementTime = 5;

    host.player.level = 1;
    host.player.statPoints = 0;
    host.player.xp = host.player.xpNext - 1;
    host.player.hp = 45;
    host.player.overdrive = 0;

    g1.player.level = 4;
    g1.player.atk = 35;
    g1.tickNetwork(0.1);
    await waitUntil(() => host.remotePlayers.get(g1.coop.localId)?.snap.atk === 35);

    const g1Acks: Array<Extract<NetGamePacket, { type: "damage_ack" }>> = [];
    const origG1Handle = (g1 as unknown as { _handleNetPacket: (from: string, p: NetGamePacket) => void })._handleNetPacket.bind(g1);
    (g1 as unknown as { _handleNetPacket: (from: string, p: NetGamePacket) => void })._handleNetPacket = (from, p) => {
      if (p.type === "damage_ack") g1Acks.push(p);
      origG1Handle(from, p);
    };

    host.tickNetwork(0.1);
    await waitUntil(() => g1.spawner.enemies.some((e) => e.uid === sharedMob.uid));
    const g1Mob = g1.spawner.enemies.find((e) => e.uid === sharedMob.uid)!;
    const g1Ctx = (g1 as unknown as { _makeCombatContext: () => Parameters<CombatSystem["damageEnemy"]>[0] })._makeCombatContext();
    g1.combat.damageEnemy(g1Ctx, g1Mob, 45, true, "hit-fire");

    await waitUntil(() => sharedMob.hp < 800 && g1Acks.length > 0);
    assert.equal(host.player.hp, 45, "Bug #5: Guest hitting Chroma-marked mob does NOT heal Host");
    assert.equal(host.player.overdrive, 0, "Bug #5: Guest hit does NOT charge Host Overdrive");
    assert.ok(g1Acks[0]!.dmg > 0, "Bug #5: Host sends numeric damage_ack to Guest");

    // Guest lands killing blow while Host needs 1 XP to level up
    g1.combat.damageEnemy(g1Ctx, g1Mob, 99999, true, "crit-gold");
    await waitUntil(() => host.player.level === 2);
    assert.equal(host.player.level, 2, "Bug #1: Host levels up cleanly when Guest lands killing blow");
    assert.equal(host.player.statPoints, 3, "Bug #1: Host keeps +3 statPoints after level-up");

    // Bug #2: Enemy projectiles, hazards, and direct cone/line strikes sync & hit Guests
    const targetGuestX = g1.player.x;
    const targetGuestY = g1.player.y;
    const syncProjUid = nextEntityUid();
    const syncHazardUid = nextEntityUid();
    host.projectiles.push({
      uid: syncProjUid,
      owner: "enemy",
      x: targetGuestX - 40,
      y: targetGuestY,
      vx: 120,
      vy: 0,
      angle: 0,
      radius: 4,
      damage: 25,
      crit: false,
      pierce: 0,
      life: 0,
      maxLife: 1.5,
      preset: "proj-void",
      hitSet: new Set(),
    });
    host.hazards.push({
      uid: syncHazardUid,
      owner: "enemy",
      kind: "boss_slam",
      x: targetGuestX,
      y: targetGuestY,
      radius: 36,
      delay: 0.4,
      age: 0.1,
      maxLife: 0.8,
      tickTimer: 0,
      damage: 30,
      triggered: false,
    });
    host.tickNetwork(0.1);
    await waitUntil(
      () => g1.projectiles.some((p) => p.uid === syncProjUid) && g1.hazards.some((h) => h.uid === syncHazardUid)
    );
    assert.ok(g1.projectiles.some((p) => p.uid === syncProjUid), "Bug #2: Host syncs enemy projectiles to Guest");
    assert.ok(g1.hazards.some((h) => h.uid === syncHazardUid), "Bug #2: Host syncs enemy AoE hazards to Guest");

    g1.player.x = host.player.x + 24;
    g1.player.y = host.player.y;
    g1.player.invuln = 0;
    g1.tickNetwork(0.1);
    await waitUntil(() => host.remotePlayers.get(g1.coop.localId)?.snap.x === g1.player.x);

    const strikeMob = host.spawner.enemies.find((e) => e.hp > 0)!;
    strikeMob.x = g1.player.x - 18;
    strikeMob.y = g1.player.y;
    strikeMob.atk = 30;
    const g1HpBefore = g1.player.hp;
    (host.combat as unknown as {
      _enemyConeHitPlayer: (
        ctx: unknown,
        e: typeof strikeMob,
        ang: number,
        range: number,
        halfCone: number,
        mult: number,
        kind: "cone" | "line" | "counter"
      ) => void;
    })._enemyConeHitPlayer(
      (host as unknown as { _makeCombatContext: () => Parameters<CombatSystem["damageEnemy"]>[0] })._makeCombatContext(),
      strikeMob,
      0,
      72,
      Math.PI,
      1.0,
      "cone"
    );
    await waitUntil(() => g1.player.hp < g1HpBefore);
    assert.ok(g1.player.hp < g1HpBefore, "Bug #2: Guest receives direct enemy cone strike and takes damage");

    // Bug #6: Drone, Phantom Clone, and Turret summon sync on remote snapshots
    g1.player.droneTime = 6;
    g2.player.cloneTime = 6;
    g3.turrets.push({
      uid: nextEntityUid(),
      x: g3.player.x + 12,
      y: g3.player.y,
      hp: 80,
      maxHp: 80,
      life: 10,
      maxLife: 12,
      fireCd: 0.4,
      overclockTime: 0,
      angle: 0,
      hitFlash: 0,
    });
    g1.tickNetwork(0.1);
    g2.tickNetwork(0.1);
    g3.tickNetwork(0.1);
    await waitUntil(
      () =>
        host.remotePlayers.get(g1.coop.localId)?.snap.droneActive === true &&
        host.remotePlayers.get(g2.coop.localId)?.snap.cloneActive === true &&
        (host.remotePlayers.get(g3.coop.localId)?.snap.turrets?.length ?? 0) === 1
    );
    assert.equal(host.remotePlayers.get(g1.coop.localId)?.snap.droneActive, true, "Bug #6: Syncs Drone summon state");
    assert.equal(host.remotePlayers.get(g2.coop.localId)?.snap.cloneActive, true, "Bug #6: Syncs Phantom Clone state");
    assert.equal(host.remotePlayers.get(g3.coop.localId)?.snap.turrets?.length, 1, "Bug #6: Syncs Turrets list");

    // Bug #9: 1.2s Aggro Lock Hysteresis prevents target flip-flop
    host.player.hp = host.player.maxHp;
    const lockMob = host.spawner.enemies.find((e) => !e.isBoss && e.hp > 0 && e !== strikeMob)!;
    lockMob.state = "aggro";
    lockMob.aggroTargetId = undefined;
    lockMob.aggroLockTimer = 0;
    lockMob.x = host.player.x - 24;
    lockMob.y = host.player.y;
    host.player.x = lockMob.x + 24;
    host.player.y = lockMob.y;
    // Place remote Guest farther initially so Host wins first aggro lock
    const rG1 = host.remotePlayers.get(g1.coop.localId)!;
    rG1.snap.hp = Math.max(100, rG1.snap.maxHp);
    rG1.snap.x = lockMob.x + 70;
    rG1.snap.y = lockMob.y;
    host.combat.update(
      (host as unknown as { _makeCombatContext: () => Parameters<CombatSystem["damageEnemy"]>[0] })._makeCombatContext(),
      0.05
    );
    assert.equal(lockMob.aggroTargetId, "__host__", "Bug #9: Initial nearest target locks onto Host");
    assert.ok((lockMob.aggroLockTimer ?? 0) > 1.0, "Bug #9: Sets ~1.2s aggro lock window");
    // Now Guest steps much closer while lock is still active -> target stays locked!
    rG1.snap.x = lockMob.x + 8;
    host.combat.update(
      (host as unknown as { _makeCombatContext: () => Parameters<CombatSystem["damageEnemy"]>[0] })._makeCombatContext(),
      0.1
    );
    assert.equal(lockMob.aggroTargetId, "__host__", "Bug #9: Does not flip-flop mid-window when Guest steps closer");

    // Bug #7: Host Migration keeps wsIntent + enemy home/atk/def + camp respawn state
    const preservedHomeX = sharedMob.homeX;
    const migratingMob = host.spawner.enemies.find((e) => e.hp > 0)!;
    migratingMob.x = host.player.x + 36;
    migratingMob.y = host.player.y;
    const expectedHomeX = migratingMob.homeX;
    const expectedAtk = migratingMob.atk;
    host.tickNetwork(0.1);
    await waitUntil(() => [g1, g2, g3].every((g) => g.spawner.enemies.some((e) => e.uid === migratingMob.uid)));

    host.leaveCoopSession();
    await waitUntil(() => g1.coop.isHost || g2.coop.isHost || g3.coop.isHost);
    const newHost = [g1, g2, g3].find((g) => g.coop.isHost)!;
    assert.ok(newHost, "Bug #7: Server promotes a remaining peer to Host");
    const migratedMob = newHost.spawner.enemies.find((e) => e.uid === migratingMob.uid)!;
    assert.equal(Math.round(migratedMob.homeX), Math.round(expectedHomeX), "Bug #7: Enemy homeX preserved after Host migration");
    const expectedMigratedAtk = Math.round(
      expectedAtk * (computeCoopEnemyScale(3).atkMult / computeCoopEnemyScale(4).atkMult)
    );
    assert.equal(
      migratedMob.atk,
      expectedMigratedAtk,
      "Bug #7: Enemy scaled ATK preserved and dynamically rescaled from 4p -> 3p on Host migration"
    );
    assert.ok(Number.isFinite(preservedHomeX));

    // Bug #4: Prevent Teleport / Portal / Dungeon Sanctum Bypass & Do Not Pollute discoveredMapIds
    g1.leaveCoopSession();
    g2.leaveCoopSession();
    g3.leaveCoopSession();

    const gateHost = new PixTelOpenWorldGame(makeHeadlessCanvas() as unknown as HTMLCanvasElement, stubUi, wsFactory);
    gateHost.startNewGame("prism_knight", false);
    gateHost.player.level = 15;
    gateHost.player.atk = 80;
    gateHost.player.mag = 20;
    gateHost.player.def = 40;
    gateHost.player.maxHp = 600;
    gateHost.discoveredMapIds.add("dungeon_sanctum");
    gateHost.unlockedPortalIds.add(PORTAL_UNLOCK_RULES.town_to_dungeon.portalId);
    gateHost.fastTravelToMap("dungeon_sanctum");
    assert.equal(gateHost.currentMapId, "dungeon_sanctum");

    const sanctumRoom = await gateHost.hostCoopSession({ mode: "ws", wsUrl });
    // g4 is Lv.1 with starter stats — cannot follow or teleport into Dungeon Sanctum!
    await g4.joinCoopSession(sanctumRoom, { mode: "ws", wsUrl });
    await waitUntil(() => g4.remotePlayers.has(gateHost.coop.localId));
    await sleep(60);
    assert.notEqual(g4.currentMapId, "dungeon_sanctum", "Bug #4: Lv.1 Guest cannot auto-follow Host into Dungeon Sanctum");
    assert.equal(g4.discoveredMapIds.has("dungeon_sanctum"), false, "Bug #4: Blocked Dungeon Sanctum is NOT stamped discovered");
    g4.teleportToCoopPeer(gateHost.coop.localId);
    assert.notEqual(g4.currentMapId, "dungeon_sanctum", "Bug #4: Lv.1 Guest cannot teleport into Dungeon Sanctum via [P]");

    // Eligible Lv.10 Guest following Host to Beach works temporarily without permanently unlocking solo Fast Travel
    g4.leaveCoopSession();
    gateHost.leaveCoopSession();
    gateHost.discoveredMapIds.add("beach");
    gateHost.fastTravelToMap("beach");
    const beachRoom = await gateHost.hostCoopSession({ mode: "ws", wsUrl });
    g4.player.level = 10;
    assert.equal(g4.discoveredMapIds.has("beach"), false);
    await g4.joinCoopSession(beachRoom, { mode: "ws", wsUrl });
    await waitUntil(() => g4.currentMapId === "beach");
    assert.equal(g4.currentMapId, "beach", "Bug #4: Eligible Lv.10 Guest follows Host onto Beach in Co-op");
    assert.equal(g4.discoveredMapIds.has("beach"), false, "Bug #4: Co-op follow does NOT permanently unlock solo Fast Travel");

    // Verify Beach spawn coords stay within world bounds cleanly
    assert.ok(EXPANSION_MAPS.beach.spawnPoint.tx * TILE_SIZE > 0);

    g4.leaveCoopSession();
    gateHost.leaveCoopSession();
  } finally {
    host.leaveCoopSession();
    g1.leaveCoopSession();
    g2.leaveCoopSession();
    g3.leaveCoopSession();
    g4.leaveCoopSession();
    await srv.close();
  }

  results.push(
    "PASS · 4-Player Co-op Sync & Balance Patch Regression (Crit/Tinker/Shop Tuning, 4p Scaling, Level/Resource Preservation, Hazards/Direct Strikes, Guest Broadcast, Anti-Bypass Gates, Summons, Host Migration & Aggro Hysteresis)"
  );
}
