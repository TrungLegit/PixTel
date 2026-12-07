import assert from "node:assert/strict";
import WebSocket from "ws";
import { CLASSES, getClassDef } from "../src/data/classes";
import { ITEMS, canClassEquip, createItemInstance, resolveClassReward } from "../src/data/items";
import { VALID_ATTENDANCE_CLASSES, resolveAttendanceDayReward } from "../src/data/attendanceRewards";
import { RANGER_EQUIPMENT_ITEMS } from "../src/data/rangerItems";
import { TILE_SIZE } from "../src/data/worldConfig";
import type { WebSocketLike } from "../src/net/coopClient";
import { startCoopServer } from "../server/coopServer";
import {
  computeAttackSpeedSnapshot,
  getServerMinAttackIntervalMs,
} from "../src/systems/attackSpeed";
import type { CombatContext } from "../src/systems/combat";
import { TileKind } from "../src/world/tileKind";
import { PixTelOpenWorldGame } from "../src/game";
import type { RangerWeaponSubtype } from "../src/data/types";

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

export async function runRangerClassTests(
  results: string[],
  makeMockCanvas: () => unknown
): Promise<void> {
  // 1. Class & Catalog Registration
  const rangerDef = getClassDef("chroma_ranger");
  assert.equal(rangerDef.id, "chroma_ranger");
  assert.equal(CLASSES.length, 5);
  assert.ok(VALID_ATTENDANCE_CLASSES.includes("chroma_ranger"), "Attendance validates chroma_ranger");
  const day3 = resolveAttendanceDayReward(3, "chroma_ranger");
  assert.ok(day3.items.some((i) => i.defId === "wpn_emerald_recurve"), "Day 3 grants Ranger recurve bow");
  const day7 = resolveAttendanceDayReward(7, "chroma_ranger");
  assert.ok(day7.items.some((i) => i.defId === "wpn_blaze_elem_bow"), "Day 7 grants Ranger elemental bow");
  assert.equal(resolveClassReward("chroma_ranger", "starter_weapon"), "wpn_oak_shortbow");

  // Weapons strictly locked to chroma_ranger
  assert.equal(canClassEquip(ITEMS.wpn_oak_shortbow, "chroma_ranger"), true);
  assert.equal(canClassEquip(ITEMS.wpn_oak_shortbow, "prism_knight"), false);
  assert.equal(canClassEquip(ITEMS.wpn_amber_heavy_crossbow, "pixel_tinker"), false);
  assert.equal(canClassEquip(ITEMS.wpn_starter, "chroma_ranger"), false);

  // All 8 weapon subtypes exist in Ranger catalog
  const foundSubtypes = new Set<RangerWeaponSubtype>();
  for (const it of Object.values(RANGER_EQUIPMENT_ITEMS)) {
    if (it.rangerSpec) foundSubtypes.add(it.rangerSpec.subtype);
  }
  const requiredSubtypes: RangerWeaponSubtype[] = [
    "shortbow",
    "longbow",
    "recurve_bow",
    "elemental_bow",
    "light_crossbow",
    "heavy_crossbow",
    "repeating_crossbow",
    "precision_crossbow",
  ];
  for (const st of requiredSubtypes) {
    assert.ok(foundSubtypes.has(st), `Ranger catalog defines weapon subtype ${st}`);
  }

  // 2. Per-Hero FPS-Independent Attack Cadence Formula Verification
  const knightSnap = computeAttackSpeedSnapshot({ classId: "prism_knight" });
  const rangerShortSnap = computeAttackSpeedSnapshot({
    classId: "chroma_ranger",
    weaponDef: ITEMS.wpn_oak_shortbow,
    equipmentAttackSpeedBonusPct: 12,
  });
  const rangerHeavySnap = computeAttackSpeedSnapshot({
    classId: "chroma_ranger",
    weaponDef: ITEMS.wpn_amber_heavy_crossbow,
  });
  assert.ok(
    rangerShortSnap.effectiveAttackInterval < rangerHeavySnap.effectiveAttackInterval,
    `Shortbow fires faster (${rangerShortSnap.effectiveAttackInterval.toFixed(3)}s) than Heavy Crossbow (${rangerHeavySnap.effectiveAttackInterval.toFixed(3)}s)`
  );
  assert.ok(
    Math.abs(knightSnap.effectiveAttackInterval - 0.36) < 0.01,
    "Prism Knight base attack interval matches MMORPG Power Budget (0.36s)"
  );

  // Simulate 5.0 seconds of continuous Shortbow primary attack at 30 FPS, 60 FPS, and 120 FPS
  const shotCounts: number[] = [];
  for (const fps of [30, 60, 120]) {
    const dt = 1 / fps;
    const g = new PixTelOpenWorldGame(makeMockCanvas() as HTMLCanvasElement, {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    g.startNewGame("chroma_ranger", false, `Ranger${fps}`, false);
    g.inv.addItem("wpn_oak_shortbow", 1);
    const bowInst = g.inv.bag.find((b) => b.defId === "wpn_oak_shortbow")!;
    assert.ok(bowInst, "Oak Shortbow added");
    g.inv.equipFromBag(bowInst.uid, "chroma_ranger");
    g.recalcPlayerStats(false);
    const ctx = {
      player: g.player,
      inv: g.inv,
      world: g.world,
      spawner: g.spawner,
      vfx: g.vfx,
      colorSys: g.colorSys,
      quests: g.quests,
      projectiles: g.projectiles,
      turrets: g.turrets,
      hazards: g.hazards,
      addShake: () => {},
      addHitstop: () => {},
      notify: () => {},
      getCoopPartySize: () => 1,
    };
    let shots = 0;
    const steps = Math.round(5.0 * fps);
    for (let i = 0; i < steps; i++) {
      g.combat.update(ctx, dt);
      const prevNext = g.player.nextAttackTime ?? 0;
      g.combat.performPrimaryAttack(ctx);
      if ((g.player.nextAttackTime ?? 0) > prevNext) shots++;
    }
    shotCounts.push(shots);
  }
  const [shots30, shots60, shots120] = shotCounts;
  assert.ok(shots30 >= 24 && shots30 <= 34, `30 FPS Shortbow shot count plausible (${shots30})`);
  assert.ok(
    Math.abs(shots30 - shots60) <= 1 && Math.abs(shots60 - shots120) <= 1,
    `Attack cadence independent of render FPS (30FPS=${shots30}, 60FPS=${shots60}, 120FPS=${shots120})`
  );

  // 3. Crossbow Magazine, [R] Reload, Piercing Shot Falloff, Volley, Chromatic Hunt [Q], Precision Combo & Weak Points
  const game = new PixTelOpenWorldGame(makeMockCanvas() as HTMLCanvasElement, {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: () => {},
    onBossVictory: () => {},
  });
  game.startNewGame("chroma_ranger", false, "HuntMaster", false);
  game.inv.addItem("wpn_scout_light_crossbow", 1);
  const xbowInst = game.inv.bag.find((b) => b.defId === "wpn_scout_light_crossbow")!;
  assert.ok(xbowInst, "Light crossbow added");
  game.inv.equipFromBag(xbowInst.uid, "chroma_ranger");
  game.recalcPlayerStats(false);
  assert.equal(game.player.rangerMaxAmmo, 4, "Light Crossbow magazine size = 4");
  assert.equal(game.player.rangerAmmo, 4, "Crossbow starts full mag");

  const ctx = {
    player: game.player,
    inv: game.inv,
    world: game.world,
    spawner: game.spawner,
    vfx: game.vfx,
    colorSys: game.colorSys,
    quests: game.quests,
    projectiles: game.projectiles,
    turrets: game.turrets,
    hazards: game.hazards,
    addShake: () => {},
    addHitstop: () => {},
    notify: () => {},
    getCoopPartySize: () => 1,
  };

  // Fire 1 bolt -> ammo drops to 3, then trigger [R] reload and simulate completion
  game.combat.performPrimaryAttack(ctx);
  assert.equal(game.player.rangerAmmo, 3, "Crossbow shot consumes 1 bolt");
  const reloadStarted = game.combat.triggerRangerReload(ctx, true);
  assert.equal(reloadStarted, true, "Manual reload [R] starts cleanly");
  for (let i = 0; i < 45; i++) game.combat.update(ctx, 1 / 60);
  assert.equal(game.player.rangerAmmo, 4, "Reload restores magazine to 4");

  // Precision Combo miss penalty vs hit reward + Boss Weak Point bonus
  game.discoveredMapIds.add("meadow");
  game.fastTravelToMap("meadow");
  const enemy = game.spawner.enemies[0];
  assert.ok(enemy, "World has an enemy to test Ranger projectiles");
  enemy.x = game.player.x + 36;
  enemy.y = game.player.y;
  enemy.hp = 5000;
  enemy.maxHp = 5000;
  enemy.def = 15;
  enemy.invuln = 0;
  enemy.radius = Math.max(10, enemy.radius);
  enemy.weakPointActive = true;
  // Player shoots from angle PI relative to enemy -> incomingSide is Math.PI
  enemy.weakPointAngle = Math.PI;
  game.player.aimAngle = 0;
  game.player.nextAttackTime = 0;
  game.player.atkCd = 0;
  const hpBeforeWp = enemy.hp;
  game.combat.performPrimaryAttack(ctx);
  for (let i = 0; i < 30; i++) game.combat.update(ctx, 1 / 60);
  const wpDmg = hpBeforeWp - enemy.hp;
  assert.ok(wpDmg > 0, `Projectile hit enemy for ${wpDmg} dmg`);
  assert.ok((game.player.precisionCombo ?? 0) >= 1, "Precision Combo builds on hit");

  // Volley fan test (spawns 5 independent arrows)
  game.inv.addItem("wpn_emerald_recurve", 1);
  const recurveInst = game.inv.bag.find((b) => b.defId === "wpn_emerald_recurve")!;
  game.inv.equipFromBag(recurveInst.uid, "chroma_ranger");
  game.recalcPlayerStats(false);
  game.projectiles.length = 0;
  game.player.skillCd = 0;
  game.combat.performSkillE(ctx);
  assert.equal(game.projectiles.length, 5, "Volley spawns 5 spread projectiles with independent hitSets");

  // Chromatic Hunt [Q] Overdrive test (7s duration)
  game.player.overdrive = 100;
  game.combat.performUltimateQ(ctx);
  assert.ok((game.player.chromaticHuntTime ?? 0) >= 6.5, "Chromatic Hunt [Q] activates 7s hunter aura state");
  assert.equal(game.player.overdrive, 0, "Chromatic Hunt consumes 100 Overdrive");

  // Smart Auto-Aim toggle
  const afterToggle = game.toggleSmartAutoAim();
  assert.equal(afterToggle, false);
  assert.equal(game.computeAutoAimAngle(), null, "Manual aim disables Smart Auto-Aim lock");
  assert.equal(game.toggleSmartAutoAim(), true);

  // Server cadence guard sanity
  assert.ok(getServerMinAttackIntervalMs("chroma_ranger") >= 55);

  // 4. Crossbow critDmgBonus, same-magSize defId swap reset, and Charged Shot magazine/reload gate
  const xbowGame = new PixTelOpenWorldGame(makeMockCanvas() as HTMLCanvasElement, {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: () => {},
    onBossVictory: () => {},
  });
  xbowGame.startNewGame("chroma_ranger", false, "XbowAudit", false);
  xbowGame.player.level = 18;
  xbowGame.inv.addItem("wpn_deadeye_crossbow", 1);
  xbowGame.inv.addItem("exo_piercing_arbalest", 1);
  const deadeyeInst = xbowGame.inv.bag.find((b) => b.defId === "wpn_deadeye_crossbow")!;
  const arbalestInst = xbowGame.inv.bag.find((b) => b.defId === "exo_piercing_arbalest")!;
  xbowGame.inv.equipFromBag(deadeyeInst.uid, "chroma_ranger");
  xbowGame.recalcPlayerStats(false);
  assert.ok(xbowGame.player.critDmgPct >= 112, `Deadeye critDmgPct includes rSpec.critDmgBonus (${xbowGame.player.critDmgPct})`);
  assert.ok(xbowGame.player.critMult >= 3.0, `Deadeye critMult reflects combined critDmgPct (${xbowGame.player.critMult})`);

  const xCtx = (xbowGame as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext();
  // Drain 3-bolt magazine (2 primary + 1 charged) -> auto-reloads
  xbowGame.player.nextAttackTime = 0;
  xbowGame.player.atkCd = 0;
  xbowGame.combat.performPrimaryAttack(xCtx);
  assert.equal(xbowGame.player.rangerAmmo, 2);
  xbowGame.player.nextAttackTime = 0;
  xbowGame.player.atkCd = 0;
  xbowGame.combat.performPrimaryAttack(xCtx);
  assert.equal(xbowGame.player.rangerAmmo, 1);

  xbowGame.projectiles.length = 0;
  xbowGame.player.stamina = xbowGame.player.maxStamina;
  xbowGame.combat.performChargedAttack(xCtx, false);
  assert.equal(xbowGame.projectiles.length, 1, "Charged shot fires when 1 bolt remains");
  assert.equal(xbowGame.player.rangerAmmo, 0, "Charged shot consumes last bolt");
  assert.ok((xbowGame.player.rangerReloadTimer ?? 0) > 0, "Charged shot on last bolt triggers auto-reload");

  // Attempting Charged Shot or mobileStartAttack mid-reload is blocked cleanly
  xbowGame.projectiles.length = 0;
  xbowGame.combat.performChargedAttack(xCtx, true);
  assert.equal(xbowGame.projectiles.length, 0, "Charged shot blocked while reloading at 0 ammo");
  xbowGame.mobileStartAttack(0);
  assert.equal(xbowGame.player.charging, false, "mobileStartAttack cannot initiate charge while reloading");

  // Swapping to another Crossbow with the SAME magazineSize=3 resets reload & refills ammo
  xbowGame.inv.equipFromBag(arbalestInst.uid, "chroma_ranger");
  xbowGame.recalcPlayerStats(false);
  assert.equal(xbowGame.player.rangerAmmo, 3, "Swapping Crossbow defId with same magazineSize refills ammo");
  assert.equal(xbowGame.player.rangerReloadTimer, 0, "Swapping Crossbow defId resets reload timer");

  // 5. Bow chargeMaxSec thresholds, Mobile Auto-Aim range >= 280, & computeEquipScore
  xbowGame.inv.addItem("wpn_oak_shortbow", 1);
  xbowGame.inv.addItem("wpn_frost_longbow", 1);
  const shortInst = xbowGame.inv.bag.find((b) => b.defId === "wpn_oak_shortbow")!;
  const longInst = xbowGame.inv.bag.find((b) => b.defId === "wpn_frost_longbow")!;
  xbowGame.inv.equipFromBag(shortInst.uid, "chroma_ranger");
  xbowGame.recalcPlayerStats(false);
  const shortChargeReq = xbowGame.getRequiredChargeSec();
  xbowGame.inv.equipFromBag(longInst.uid, "chroma_ranger");
  xbowGame.recalcPlayerStats(false);
  const longChargeReq = xbowGame.getRequiredChargeSec();
  assert.ok(shortChargeReq < longChargeReq, `Shortbow charges faster (${shortChargeReq}s) than Longbow (${longChargeReq}s)`);

  // Mobile Smart Auto-Aim covers scaled Deadeye range > 280px
  xbowGame.inv.equipFromBag(deadeyeInst.uid, "chroma_ranger");
  xbowGame.recalcPlayerStats(false);
  xbowGame.discoveredMapIds.add("meadow");
  xbowGame.fastTravelToMap("meadow");
  const farEnemy = xbowGame.spawner.enemies[0]!;
  farEnemy.x = xbowGame.player.x + 330;
  farEnemy.y = xbowGame.player.y;
  farEnemy.hp = 3000;
  farEnemy.maxHp = 3000;
  assert.notEqual(xbowGame.computeAutoAimAngle(), null, "Mobile Smart Auto-Aim locks onto target at 330px (>280px)");

  const featherQuiver = createItemInstance("chp_quiver_feather", 1, 0);
  const breezeRing = createItemInstance("rng_breeze", 1, 0);
  assert.ok(
    xbowGame.inv.computeEquipScore(featherQuiver) > xbowGame.inv.computeEquipScore(breezeRing),
    "T3 Ranger Quiver outscores T2 Breeze Ring in computeEquipScore"
  );

  // 6. Weak Point 0.28s ICD, +135° shift, non-crit critMult & slow Crossbow Boss Shatter
  xbowGame.inv.addItem("wpn_amber_heavy_crossbow", 1);
  const heavyInst = xbowGame.inv.bag.find((b) => b.defId === "wpn_amber_heavy_crossbow")!;
  xbowGame.inv.equipFromBag(heavyInst.uid, "chroma_ranger");
  xbowGame.recalcPlayerStats(false);
  xbowGame.player.crit = 0; // force non-crit base shot to verify Weak Point applies critMult!
  const bossMob = xbowGame.spawner.enemies.find((e) => e.isBoss) ?? xbowGame.spawner.enemies[0]!;
  bossMob.isBoss = true;
  bossMob.x = xbowGame.player.x + 42;
  bossMob.y = xbowGame.player.y;
  bossMob.homeX = bossMob.x;
  bossMob.homeY = bossMob.y;
  bossMob.state = "aggro";
  bossMob.maxHp = 60000;
  bossMob.hp = 60000;
  bossMob.def = 44;
  bossMob.level = 18;
  bossMob.weakPointActive = true;
  bossMob.weakPointAngle = Math.PI;
  bossMob.weakPointIcd = 0;
  bossMob.bleachShield = 0;

  xbowGame.projectiles.length = 0;
  xbowGame.player.aimAngle = 0;
  xbowGame.player.nextAttackTime = 0;
  xbowGame.player.atkCd = 0;
  const wpCtx = (xbowGame as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext();
  wpCtx.onBossLockTrigger = undefined;
  const prevRng = Math.random;
  Math.random = () => 0.99; // ensure non-crit roll (since crit = 0, roll = 99 >= crit)
  try {
    xbowGame.combat.performPrimaryAttack(wpCtx);
    const baseProjDmg = xbowGame.projectiles[0]!.damage;
    const hpStart = bossMob.hp;
    // Step 0.08s: bolt hits Weak Point (not shatter yet at 0.10s)
    for (let i = 0; i < 6; i++) xbowGame.combat.update(wpCtx, 1 / 60);
    const firstHitDmg = hpStart - bossMob.hp;
    assert.ok(firstHitDmg > baseProjDmg * 1.4, `Weak Point upgraded non-crit shot with critMult (${firstHitDmg} vs base ${baseProjDmg})`);
    assert.ok((bossMob.weakPointIcd ?? 0) > 0.1, "Weak Point sets ~0.28s ICD on hit");
    assert.ok(Math.abs((bossMob.weakPointAngle ?? 0) - Math.PI) > 1.5, "Weak Point shifts angle by ~135° on hit");
    // Step another 0.12s: delayed Crossbow shatter tick lands!
    const hpBeforeShatter = bossMob.hp;
    for (let i = 0; i < 10; i++) xbowGame.combat.update(wpCtx, 1 / 60);
    assert.ok(bossMob.hp < hpBeforeShatter, "Slow heavy Crossbow triggers delayed armor-pierce shatter tick vs Boss");
  } finally {
    Math.random = prevRng;
  }

  // 7. Multi-arrow shared comboToken, Muzzle wall safety, Point-blank reach, AoE arrow, Frost [E] ice, Quiver +30% ASPD
  xbowGame.inv.addItem("wpn_volt_repeating_crossbow", 1);
  xbowGame.inv.addItem("wpn_blaze_elem_bow", 1);
  xbowGame.inv.addItem("wpn_prism_wind_bow", 1);
  const repInst = xbowGame.inv.bag.find((b) => b.defId === "wpn_volt_repeating_crossbow")!;
  const blazeInst = xbowGame.inv.bag.find((b) => b.defId === "wpn_blaze_elem_bow")!;
  const prismBowInst = xbowGame.inv.bag.find((b) => b.defId === "wpn_prism_wind_bow")!;

  // Multi-arrow shared comboToken: 1 bolt hits, 1 bolt misses -> combo NOT penalized
  xbowGame.inv.equipFromBag(repInst.uid, "chroma_ranger");
  xbowGame.recalcPlayerStats(false);
  xbowGame.projectiles.length = 0;
  xbowGame.player.precisionCombo = 3;
  xbowGame.player.precisionComboTimer = 4.5;
  bossMob.x = xbowGame.player.x + 28;
  bossMob.y = xbowGame.player.y - 2;
  xbowGame.player.aimAngle = 0;
  xbowGame.player.nextAttackTime = 0;
  xbowGame.player.atkCd = 0;
  xbowGame.combat.performPrimaryAttack(wpCtx);
  assert.equal(xbowGame.projectiles.length, 2, "Repeating crossbow spawns 2 bolts");
  // Force bolt 0 to miss completely and expire, while bolt 1 hits enemy
  xbowGame.projectiles[0]!.vy = -200;
  xbowGame.projectiles[0]!.life = xbowGame.projectiles[0]!.maxLife - 0.01;
  for (let i = 0; i < 20; i++) xbowGame.combat.update(wpCtx, 1 / 60);
  assert.ok((xbowGame.player.precisionCombo ?? 0) >= 3, "precisionCombo is NOT penalized when at least 1 bolt hits");

  // Frost Longbow [E] inherits "ice" element
  xbowGame.inv.equipFromBag(longInst.uid, "chroma_ranger");
  xbowGame.recalcPlayerStats(false);
  xbowGame.projectiles.length = 0;
  xbowGame.player.skillCd = 0;
  xbowGame.combat.performSkillE(wpCtx);
  assert.equal(xbowGame.projectiles[0]?.element, "ice", "wpn_frost_longbow [E] inherits ice element");

  // Prism Wind Bow [E] grants +30% ASPD (quiverHasteTime) without unstated atkBuffTime
  xbowGame.inv.equipFromBag(prismBowInst.uid, "chroma_ranger");
  xbowGame.recalcPlayerStats(false);
  const snapBeforeQ = xbowGame.combat.getPlayerAttackSnapshot(wpCtx);
  xbowGame.projectiles.length = 0;
  xbowGame.player.skillCd = 0;
  xbowGame.player.atkBuffTime = 0;
  xbowGame.combat.performSkillE(wpCtx);
  const snapAfterQ = xbowGame.combat.getPlayerAttackSnapshot(wpCtx);
  assert.ok((xbowGame.player.quiverHasteTime ?? 0) >= 3.8, "ws_prism_quiver activates 4s quiverHasteTime");
  assert.equal(xbowGame.player.atkBuffTime, 0, "ws_prism_quiver no longer grants unstated atkBuffTime");
  assert.ok(snapAfterQ.effectiveAttackInterval < snapBeforeQ.effectiveAttackInterval, "ws_prism_quiver speeds up attack cadence");

  // Blaze Elemental Bow [E] triggers 34px AoE splash onto nearby secondary enemy
  xbowGame.inv.equipFromBag(blazeInst.uid, "chroma_ranger");
  xbowGame.recalcPlayerStats(false);
  const primaryMob = xbowGame.spawner.enemies[0]!;
  const splashMob = xbowGame.spawner.enemies[1]!;
  assert.ok(primaryMob && splashMob && primaryMob !== splashMob, "Need 2 enemies to verify AoE splash");
  primaryMob.x = xbowGame.player.x + 40;
  primaryMob.y = xbowGame.player.y;
  primaryMob.homeX = primaryMob.x;
  primaryMob.homeY = primaryMob.y;
  primaryMob.state = "aggro";
  primaryMob.hp = 5000;
  primaryMob.maxHp = 5000;
  splashMob.x = primaryMob.x;
  splashMob.y = primaryMob.y + 24; // outside arrow line, inside 34px AoE radius!
  splashMob.homeX = splashMob.x;
  splashMob.homeY = splashMob.y;
  splashMob.state = "aggro";
  splashMob.hp = 5000;
  splashMob.maxHp = 5000;
  xbowGame.projectiles.length = 0;
  xbowGame.player.aimAngle = 0;
  xbowGame.player.skillCd = 0;
  xbowGame.combat.performSkillE(wpCtx);
  for (let i = 0; i < 15; i++) xbowGame.combat.update(wpCtx, 1 / 60);
  assert.ok(splashMob.hp < 5000, `ws_elemental_arrow splashed 24px neighbor (${5000 - splashMob.hp} dmg)`);

  // Overhead Wall safety: standing directly south of a Wall row & shooting horizontally steps muzzle out of wall
  const wallTx = Math.floor(xbowGame.player.x / TILE_SIZE);
  const wallTy = Math.floor((xbowGame.player.y - 13) / TILE_SIZE);
  const savedTiles: Array<{ idx: number; val: number }> = [];
  for (let ox = -2; ox <= 2; ox++) {
    const idx = wallTy * xbowGame.world.cols + (wallTx + ox);
    savedTiles.push({ idx, val: xbowGame.world.tiles[idx] });
    xbowGame.world.tiles[idx] = TileKind.Wall;
  }
  try {
    xbowGame.projectiles.length = 0;
    xbowGame.player.nextAttackTime = 0;
    xbowGame.player.atkCd = 0;
    xbowGame.player.aimAngle = Math.PI;
    xbowGame.combat.performPrimaryAttack(wpCtx);
    assert.equal(xbowGame.projectiles.length, 1);
    const pSpawn = xbowGame.projectiles[0]!;
    assert.notEqual(
      xbowGame.world.getTileAtWorld(pSpawn.x, pSpawn.y),
      TileKind.Wall,
      "Projectile steps back out of overhead wall row"
    );
    assert.ok(pSpawn.y > wallTy * TILE_SIZE + TILE_SIZE - 0.5, "Muzzle steps below overhead wall boundary");
    for (let f = 0; f < 4; f++) xbowGame.combat.update(wpCtx, 1 / 60);
    assert.equal(xbowGame.projectiles.length, 1, "Projectile survives multiple frames next to overhead wall");
  } finally {
    for (const s of savedTiles) xbowGame.world.tiles[s.idx] = s.val;
  }

  // Point-blank 4px Weak Point shot doesn't overshoot enemy center
  primaryMob.x = xbowGame.player.x + 4;
  primaryMob.y = xbowGame.player.y;
  primaryMob.homeX = primaryMob.x;
  primaryMob.homeY = primaryMob.y;
  primaryMob.hp = 8000;
  primaryMob.maxHp = 8000;
  primaryMob.weakPointActive = true;
  primaryMob.weakPointAngle = Math.PI;
  primaryMob.weakPointIcd = 0;
  xbowGame.projectiles.length = 0;
  xbowGame.player.aimAngle = 0;
  xbowGame.player.nextAttackTime = 0;
  xbowGame.player.atkCd = 0;
  xbowGame.combat.performPrimaryAttack(wpCtx);
  assert.ok(xbowGame.projectiles[0]!.x < primaryMob.x, "Point-blank shot clamps reach before 4px enemy center");

  // 8. Live 2-Ranger Co-op WebSocket Integration: buffActive, Overworld Follow, 12-hit Burst, Pen/Poise/WeakPoint Sync
  const srv = await startCoopServer(0);
  const wsUrl = `ws://127.0.0.1:${srv.port}`;
  const wsFactory = (url: string) => new WebSocket(url) as unknown as WebSocketLike;
  const stubUi = {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: () => {},
    onBossVictory: () => {},
  };
  const rHost = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, stubUi, wsFactory);
  const rGuest = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, stubUi, wsFactory);
  try {
    rHost.startNewGame("chroma_ranger", false, "RangerHost", false);
    rGuest.startNewGame("chroma_ranger", false, "RangerGuest", false);
    rHost.player.level = 16;
    rGuest.player.level = 16;
    rGuest.inv.addItem("wpn_amber_heavy_crossbow", 1);
    rGuest.inv.addItem("chp_piercing_sight", 1);
    const gXbow = rGuest.inv.bag.find((b) => b.defId === "wpn_amber_heavy_crossbow")!;
    const gSight = rGuest.inv.bag.find((b) => b.defId === "chp_piercing_sight")!;
    rGuest.inv.equipFromBag(gXbow.uid, "chroma_ranger");
    rGuest.inv.equipFromBag(gSight.uid, "chroma_ranger");
    rGuest.recalcPlayerStats(false);

    const roomCode = await rHost.hostCoopSession({ mode: "ws", wsUrl });
    await rGuest.joinCoopSession(roomCode, { mode: "ws", wsUrl });
    await waitUntil(() => rHost.remotePlayers.size === 1 && rGuest.remotePlayers.size === 1);

    // Host fast-travels town -> quartz on Overworld -> Lv.16 Guest follows onto quartz!
    rHost.discoveredMapIds.add("quartz");
    rHost.fastTravelToMap("quartz");
    rHost.tickNetwork(0.2);
    await waitUntil(() => rGuest.currentMapId === "quartz", 2500);
    assert.equal(rGuest.currentMapId, "quartz", "Co-op Guest follows Host fast-travel across Overworld to quartz");

    // Guest activates Chromatic Hunt [Q] -> Host sees buffActive === true
    rGuest.player.overdrive = 100;
    const gCombatCtx = (rGuest as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext();
    rGuest.combat.performUltimateQ(gCombatCtx);
    rGuest.tickNetwork(0.2);
    await waitUntil(() => rHost.remotePlayers.get(rGuest.coop.localId)?.snap.buffActive === true, 2000);
    assert.equal(
      rHost.remotePlayers.get(rGuest.coop.localId)?.snap.buffActive,
      true,
      "Chromatic Hunt [Q] syncs buffActive to Co-op peers"
    );

    // Prepare Boss on Host quartz -> sync to Guest -> Guest sends 12-bolt burst + armorPenPct + poiseBreakPct + hitWeakPoint
    const hostBoss = rHost.spawner.enemies.find((e) => e.isBoss) ?? rHost.spawner.enemies[0]!;
    hostBoss.isBoss = true;
    hostBoss.x = hostBoss.homeX;
    hostBoss.y = hostBoss.homeY;
    rHost.player.x = hostBoss.x - 48;
    rHost.player.y = hostBoss.y;
    hostBoss.state = "aggro";
    hostBoss.maxHp = 80000;
    hostBoss.hp = 80000;
    hostBoss.def = 55;
    hostBoss.bleachShield = 5000;
    hostBoss.maxBleachShield = 5000;
    hostBoss.weakPointActive = true;
    hostBoss.weakPointAngle = Math.PI;
    hostBoss.weakPointIcd = 0;
    rHost.tickNetwork(0.2);
    await waitUntil(() => rGuest.spawner.enemies.some((e) => e.uid === hostBoss.uid), 2000);

    const gBoss = rGuest.spawner.enemies.find((e) => e.uid === hostBoss.uid)!;
    const gAcks: number[] = [];
    const origHandle = (rGuest as unknown as { _handleNetPacket: (from: string, p: unknown) => void })._handleNetPacket.bind(rGuest);
    (rGuest as unknown as { _handleNetPacket: (from: string, p: unknown) => void })._handleNetPacket = (from, p) => {
      const rec = p as { type?: string; dmg?: number };
      if (rec.type === "damage_ack" && typeof rec.dmg === "number") gAcks.push(rec.dmg);
      origHandle(from, p);
    };

    const prevWpAngle = hostBoss.weakPointAngle!;
    for (let h = 0; h < 12; h++) {
      rGuest.combat.damageEnemy(
        gCombatCtx,
        gBoss,
        120,
        true,
        "crit-gold",
        undefined,
        0,
        0,
        1.2,
        false,
        "skill",
        undefined,
        65,
        h === 0
      );
    }
    await waitUntil(() => gAcks.length === 12, 2500);
    assert.equal(gAcks.length, 12, "remoteHitBuckets maxBurst=16 accepts full 12-bolt Ranger Co-op burst");
    assert.ok(hostBoss.bleachShield < 5000, "Guest poiseBreakPct shreds Boss Bleach Shield on Host");
    assert.ok(
      Math.abs(hostBoss.weakPointAngle! - prevWpAngle) > 1.5,
      "Guest Weak Point hit rotates Boss weakPointAngle on Host"
    );

    // Verify armorPenPct=65 significantly beats 0% pen on 55 DEF Boss via Host damage_ack A/B check
    hostBoss.bleachShield = 0;
    const beforeABCount = gAcks.length;
    rGuest.combat.damageEnemy(gCombatCtx, gBoss, 200, true, "crit-gold", undefined, 0, 0, 1.0, false, "skill", undefined, 0, false);
    await waitUntil(() => gAcks.length === beforeABCount + 1, 2000);
    const dmgPen0 = gAcks[gAcks.length - 1]!;
    rGuest.combat.damageEnemy(gCombatCtx, gBoss, 200, true, "crit-gold", undefined, 0, 0, 1.0, false, "skill", undefined, 65, false);
    await waitUntil(() => gAcks.length === beforeABCount + 2, 2000);
    const dmgPen65 = gAcks[gAcks.length - 1]!;
    assert.ok(dmgPen65 > dmgPen0 * 1.3, `Guest armorPenPct=65 beats 0% pen on Host (${dmgPen65} vs ${dmgPen0})`);
  } finally {
    rGuest.leaveCoopSession();
    rHost.leaveCoopSession();
    await srv.close();
  }

  results.push("PASS · Suite 40: Chroma Ranger Class, 8 Bow/Crossbow Subtypes, FPS-Independent Cadence, Weak Points, Balance & 2-Ranger Co-op Sync");
}
