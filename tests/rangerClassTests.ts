import assert from "node:assert/strict";
import { CLASSES, getClassDef } from "../src/data/classes";
import { ITEMS, canClassEquip, resolveClassReward } from "../src/data/items";
import { VALID_ATTENDANCE_CLASSES, resolveAttendanceDayReward } from "../src/data/attendanceRewards";
import { RANGER_EQUIPMENT_ITEMS } from "../src/data/rangerItems";
import {
  computeAttackSpeedSnapshot,
  getServerMinAttackIntervalMs,
} from "../src/systems/attackSpeed";
import { PixTelOpenWorldGame } from "../src/game";
import type { RangerWeaponSubtype } from "../src/data/types";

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
    Math.abs(knightSnap.effectiveAttackInterval - 0.34) < 0.01,
    "Prism Knight base attack interval preserved (~0.34s)"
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
  assert.ok(shots30 >= 16 && shots30 <= 24, `30 FPS Shortbow shot count plausible (${shots30})`);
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

  // Chromatic Hunt [Q] Overdrive test
  game.player.overdrive = 100;
  game.combat.performUltimateQ(ctx);
  assert.ok((game.player.chromaticHuntTime ?? 0) >= 8.5, "Chromatic Hunt [Q] activates hunter aura state");
  assert.equal(game.player.overdrive, 0, "Chromatic Hunt consumes 100 Overdrive");

  // Smart Auto-Aim toggle
  const afterToggle = game.toggleSmartAutoAim();
  assert.equal(afterToggle, false);
  assert.equal(game.computeAutoAimAngle(), null, "Manual aim disables Smart Auto-Aim lock");
  assert.equal(game.toggleSmartAutoAim(), true);

  // Server cadence guard sanity
  assert.ok(getServerMinAttackIntervalMs("chroma_ranger") >= 55);

  results.push("PASS · Suite 40: Chroma Ranger Class, 8 Bow/Crossbow Subtypes, FPS-Independent Cadence, Weak Points & 4 Skills");
}
