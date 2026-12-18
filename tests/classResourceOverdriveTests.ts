import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CLASSES, computeEffectiveResourceCost, getClassDef, getClassResource } from "../src/data/classes";
import type { ClassId } from "../src/data/types";
import { PixTelOpenWorldGame } from "../src/game";
import type { CombatContext } from "../src/systems/combat";
import type { EnemyEntity } from "../src/world/entities";

function makeGame(makeMockCanvas: (w?: number, h?: number) => HTMLCanvasElement, classId: ClassId): PixTelOpenWorldGame {
  const g = new PixTelOpenWorldGame(makeMockCanvas(320, 180), {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: () => {},
    onBossVictory: () => {},
  });
  g.startNewGame(classId, false, `Res_${classId}`, false);
  g.discoveredMapIds.add("meadow");
  g.fastTravelToMap("meadow");
  (g as unknown as { mapLoadingTimer: number; hitstop: number }).mapLoadingTimer = 0;
  (g as unknown as { mapLoadingTimer: number; hitstop: number }).hitstop = 0;
  g.activeModal = null;
  g.tutorialActive = false;
  g.inTutorialDojo = false;
  g.player.invuln = 0;
  g.spawner.enemies.length = 0;
  g.projectiles.length = 0;
  g.hazards.length = 0;
  g.turrets.length = 0;
  return g;
}

function getCtx(g: PixTelOpenWorldGame, target?: { x: number; y: number }): CombatContext {
  const ctx = (
    g as unknown as { _makeCombatContext: (t?: { x: number; y: number }) => CombatContext }
  )._makeCombatContext(target);
  ctx.safeZone = false;
  ctx.onBossLockTrigger = undefined;
  return ctx;
}

function spawnTarget(g: PixTelOpenWorldGame, x: number, y: number, hp = 800): EnemyEntity {
  const e: EnemyEntity = {
    uid: 91000 + g.spawner.enemies.length,
    defId: "null_slime",
    campId: "res_test_camp",
    biome: "meadow",
    x,
    y,
    homeX: x,
    homeY: y,
    vx: 0,
    vy: 0,
    facing: -1,
    facingDir: "left",
    radius: 12,
    hp,
    maxHp: hp,
    atk: 25,
    def: 0,
    spd: 0,
    level: 3,
    isBoss: false,
    isWorldBoss: false,
    state: "aggro",
    patrolTargetX: x,
    patrolTargetY: y,
    patrolWait: 0,
    atkCd: 5,
    windup: 0,
    windupType: "melee",
    animKind: "idle",
    animTime: 0,
    animDuration: 0.4,
    animAngle: 0,
    telegraphX: x,
    telegraphY: y,
    telegraphRadius: 0,
    hitFlash: 0,
    slowTime: 0,
    slowMult: 1,
    rootTime: 0,
    stunTime: 0,
    knockVx: 0,
    knockVy: 0,
    element: null,
    elementTime: 0,
    burnTime: 0,
    burnTick: 0,
    poisonTime: 0,
    poisonTick: 0,
    bleedTime: 0,
    bleedTick: 0,
    bleedStacks: 0,
    vulnTime: 0,
    vulnMult: 1,
    phase: 1,
    walkTime: 0,
    bleachShield: 0,
    maxBleachShield: 0,
    bleachRegenDelay: 0,
    poiseBreakStun: 0,
    reactionIcd: 0,
    pressureScore: 0,
    pressureDecayTimer: 0,
    counterWindupTime: 0,
    counterReady: false,
    counterCooldown: 0,
    counterHitStyle: "light",
    voidMarkStacks: 0,
    voidMarkTimer: 0,
    rangerMarkStacks: 0,
  };
  g.spawner.enemies.push(e);
  return e;
}

export function runClassResourceOverdriveTests(
  makeMockCanvas: (w?: number, h?: number) => HTMLCanvasElement
): string {
  // 1. Verify all 5 classes have distinct, fully specified ClassResourceProfile & Overdrive tables (v4.7.2 rebalanced curve)
  const expectedProfiles: Record<
    ClassId,
    {
      name: string;
      shortTag: string;
      max: number;
      perLevel: number;
      regenPerSec: number;
      regenDelay: number;
      dash: number;
      sprintPerSec: number;
      charge: number;
      skillE: number;
      skillE2: number;
      odLmb: number;
      odE: number;
      odSpecial: number;
    }
  > = {
    prism_knight: {
      name: "Thể Lực",
      shortTag: "TL",
      max: 120,
      perLevel: 3,
      regenPerSec: 24,
      regenDelay: 0.55,
      dash: 14,
      sprintPerSec: 4,
      charge: 16,
      skillE: 14,
      skillE2: 8,
      odLmb: 4,
      odE: 10,
      odSpecial: 5,
    },
    chroma_mage: {
      name: "Ma Lực",
      shortTag: "ML",
      max: 150,
      perLevel: 4,
      regenPerSec: 22,
      regenDelay: 0.6,
      dash: 15,
      sprintPerSec: 4.5,
      charge: 18,
      skillE: 22,
      skillE2: 0,
      odLmb: 3,
      odE: 12,
      odSpecial: 8,
    },
    bit_rogue: {
      name: "Nội Năng",
      shortTag: "NN",
      max: 110,
      perLevel: 2,
      regenPerSec: 34,
      regenDelay: 0.35,
      dash: 10,
      sprintPerSec: 3,
      charge: 14,
      skillE: 18,
      skillE2: 0,
      odLmb: 3,
      odE: 8,
      odSpecial: 10,
    },
    pixel_tinker: {
      name: "Điện Năng",
      shortTag: "ĐN",
      max: 130,
      perLevel: 3,
      regenPerSec: 22,
      regenDelay: 0.55,
      dash: 14,
      sprintPerSec: 4,
      charge: 18,
      skillE: 24,
      skillE2: 0,
      odLmb: 3,
      odE: 10,
      odSpecial: 2,
    },
    chroma_ranger: {
      name: "Tập Trung",
      shortTag: "TT",
      max: 120,
      perLevel: 3,
      regenPerSec: 26,
      regenDelay: 0.45,
      dash: 12,
      sprintPerSec: 3.5,
      charge: 16,
      skillE: 16,
      skillE2: 0,
      odLmb: 3.5,
      odE: 10,
      odSpecial: 8,
    },
  };

  const seenColors = new Set<string>();
  const seenNames = new Set<string>();
  for (const cls of CLASSES) {
    const exp = expectedProfiles[cls.id];
    const r = getClassResource(cls.id);
    assert.equal(r.name, exp.name, `${cls.id} resource name`);
    assert.equal(r.shortTag, exp.shortTag, `${cls.id} resource shortTag`);
    assert.equal(r.max, exp.max, `${cls.id} resource max`);
    assert.equal(r.perLevel, exp.perLevel, `${cls.id} resource perLevel`);
    assert.equal(r.regenPerSec, exp.regenPerSec, `${cls.id} regenPerSec`);
    assert.equal(r.regenDelay, exp.regenDelay, `${cls.id} regenDelay`);
    assert.equal(r.costs.dash, exp.dash, `${cls.id} dash cost`);
    assert.equal(r.costs.sprintPerSec, exp.sprintPerSec, `${cls.id} sprintPerSec`);
    assert.equal(r.costs.charge, exp.charge, `${cls.id} charge cost`);
    assert.equal(r.costs.skillE, exp.skillE, `${cls.id} skillE cost`);
    assert.equal(r.costs.skillE2, exp.skillE2, `${cls.id} skillE2 cost`);
    assert.equal(r.overdriveGain.lmb, exp.odLmb, `${cls.id} LMB overdrive gain`);
    assert.equal(r.overdriveGain.skillE, exp.odE, `${cls.id} [E] overdrive gain`);
    assert.equal(r.overdriveGain.special, exp.odSpecial, `${cls.id} special overdrive gain`);
    seenColors.add(r.color);
    seenNames.add(r.name);
  }
  assert.equal(seenColors.size, 5, "All 5 classes have distinct resource bar colors");
  assert.equal(seenNames.size, 5, "All 5 classes have distinct resource names");
  assert.equal(computeEffectiveResourceCost(20, -25), 15, "staminaCostPct reduces class resource costs cleanly");
  assert.equal(computeEffectiveResourceCost(0, -25), 0, "Zero-cost actions stay 0");

  // 2. Prism Knight: Thể Lực 120 (+3/lv), Dash 14, E costs 14 (+10 Q), E2 costs 8, 5 Quang Năng refunds +18 TL, Parry & Shield Wall grant +5 Q
  {
    const g = makeGame(makeMockCanvas, "prism_knight");
    assert.equal(g.player.maxStamina, 120, "Knight starts with 120 max Thể Lực");
    assert.equal(g.player.stamina, 120);
    g.player.overdrive = 0;

    // Insufficient resource blocks Dash cleanly without exhaustion
    g.player.stamina = 10;
    g.player.dashCd = 0;
    g.combat.performDash(getCtx(g), 1, 0);
    assert.equal(g.player.dashing, 0, "Knight Dash blocked when Thể Lực < 14");
    assert.equal(g.player.exhausted, false, "Low resource never triggers turtle-walk exhaustion");

    // Dash at 120 spends 14 TL & sets 0.55s regenDelay
    g.player.stamina = 120;
    g.combat.performDash(getCtx(g), 1, 0);
    assert.ok(g.player.dashing > 0, "Knight Dash executes with >= 14 Thể Lực");
    assert.equal(g.player.stamina, 106, "Knight Dash spends 14 Thể Lực");
    assert.equal(g.player.staminaRegenDelay, 0.55, "Knight Dash sets 0.55s regenDelay");

    // [E] spends 14 TL and grants +10 Overdrive; [E2] spends 8 TL
    const target = spawnTarget(g, g.player.x + 28, g.player.y);
    g.player.stamina = 100;
    g.player.overdrive = 0;
    g.player.skillCd = 0;
    g.combat.performSkillE(getCtx(g, { x: target.x, y: target.y }));
    assert.equal(g.player.stamina, 86, "Knight [E] spends 14 Thể Lực");
    assert.equal(g.player.overdrive, 10, "Knight [E] grants +10 Overdrive");
    g.player.skillRecastLockout = 0;
    g.combat.performSkillE(getCtx(g, { x: target.x, y: target.y }));
    assert.equal(g.player.stamina, 78, "Knight [E2] Recast spends 8 Thể Lực");

    // 5th Quang Năng refunds exact +18 TL & Shield Parry grants exact +5 Overdrive
    g.player.dashing = 0;
    g.player.perfectDashWindow = 0;
    g.player.knightPrismStacks = 4;
    g.player.stamina = 50;
    g.player.overdrive = 20;
    g.player.shieldTime = 0.5;
    g.player.invuln = 0;
    g.combat.damagePlayer(getCtx(g), 30, g.player.x + 14, g.player.y);
    assert.equal(g.player.knightPrismStacks, 5, "Parry adds 5th Quang Năng stack");
    assert.equal(g.player.stamina, 68, `Knight 5/5 Quang Năng refunds exact +18 Thể Lực (got ${g.player.stamina})`);
    assert.equal(g.player.overdrive, 25, "Knight Parry grants exact +5 Overdrive");
  }

  // 3. Chroma Mage: Ma Lực 150 (+4/lv), [E] costs 22 (+12 Q), Elemental Reaction refunds +16 ML & +8 Q
  {
    const g = makeGame(makeMockCanvas, "chroma_mage");
    assert.equal(g.player.maxStamina, 150, "Mage starts with 150 Ma Lực");
    const target = spawnTarget(g, g.player.x + 48, g.player.y, 1200);
    g.player.stamina = 150;
    g.player.overdrive = 0;
    g.player.skillCd = 0;
    g.combat.performSkillE(getCtx(g, { x: target.x, y: target.y }));
    assert.equal(g.player.stamina, 128, "Mage [E] spends 22 Ma Lực");
    assert.equal(g.player.overdrive, 12, "Mage [E] grants +12 Overdrive");

    // Trigger 2-element reaction (target has ice, Mage hits with fire) -> +16 ML & +8 Q (+3 LMB Q)
    target.element = "ice";
    target.elementTime = 6.0;
    g.player.stamina = 60;
    g.player.overdrive = 0;
    g.combat.damageEnemy(getCtx(g), target, 20, false, "hit-fire", "fire", 0, 0, 0.5, false, "light");
    assert.ok(g.player.stamina >= 76, `Mage Reaction passive refunds >= +16 Ma Lực (got ${g.player.stamina})`);
    assert.ok(g.player.overdrive >= 11, `Mage LMB (+3) + Reaction (+8) grants >= 11 Overdrive (got ${g.player.overdrive})`);
  }

  // 4. Bit Rogue: Nội Năng 110 (+2/lv, fast 34/s regen, 0.35s delay), [E] costs 18 (+8 Q), [E2] costs 0, 3-stack Void Mark pop refunds +18 NN & +10 Q
  {
    const g = makeGame(makeMockCanvas, "bit_rogue");
    assert.equal(g.player.maxStamina, 110, "Rogue starts with 110 Nội Năng");
    const target = spawnTarget(g, g.player.x + 28, g.player.y, 1200);
    g.player.stamina = 110;
    g.player.overdrive = 0;
    g.player.skillCd = 0;
    g.combat.performSkillE(getCtx(g, { x: target.x, y: target.y }));
    assert.equal(g.player.stamina, 92, "Rogue [E] spends 18 Nội Năng");
    assert.equal(g.player.overdrive, 8, "Rogue [E] grants +8 Overdrive");

    // [E2] Recast is FREE (0 Nội Năng) even at 0 NN!
    g.player.stamina = 0;
    g.player.skillRecastLockout = 0;
    const anchorX = g.player.skillRecastAnchorX!;
    g.combat.performSkillE(getCtx(g));
    assert.equal(Math.round(g.player.x), Math.round(anchorX), "Rogue [E2] Shadow Return succeeds at 0 Nội Năng");
    assert.equal(g.player.stamina, 0, "Rogue [E2] spends 0 Nội Năng");

    // N3 detonate 3 Void Marks refunds +18 NN & +10 Overdrive
    target.x = g.player.x + 22;
    target.y = g.player.y;
    target.voidMarkStacks = 3;
    target.voidMarkTimer = 5.0;
    g.player.comboStep = 2;
    g.player.comboTimer = 1.0;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    g.player.stamina = 30;
    g.player.overdrive = 0;
    g.combat.performPrimaryAttack(getCtx(g, { x: target.x, y: target.y }));
    assert.ok(g.player.stamina >= 48, `Rogue Void Mark detonation refunds +18 Nội Năng (got ${g.player.stamina})`);
    assert.ok(g.player.overdrive >= 13, `Rogue N3 (+3) + 3-Mark Pop (+10) grants >= 13 Overdrive (got ${g.player.overdrive})`);
  }

  // 5. Pixel Tinker: Điện Năng 130 (+3/lv), [E] costs 24 (+10 Q), Turret shot grants +2 Q (0.5s ICD), standing near Turret boosts regen by +40%
  {
    const g = makeGame(makeMockCanvas, "pixel_tinker");
    assert.equal(g.player.maxStamina, 130, "Tinker starts with 130 Điện Năng");
    const target = spawnTarget(g, g.player.x + 80, g.player.y, 1200);
    g.player.stamina = 130;
    g.player.overdrive = 0;
    g.player.skillCd = 0;
    g.combat.performSkillE(getCtx(g, { x: g.player.x + 36, y: g.player.y }));
    assert.equal(g.player.stamina, 106, "Tinker [E] spends 24 Điện Năng");
    assert.equal(g.player.overdrive, 10, "Tinker [E] grants +10 Overdrive");
    assert.equal(g.turrets.length, 1, "Tinker [E] deploys a turret");

    // Turret fires once -> +2 Overdrive (with 0.5s ICD)
    g.player.overdrive = 0;
    g.player.turretOverdriveIcd = 0;
    g.turrets[0]!.fireCd = 0;
    g.combat.update(getCtx(g), 0.05);
    assert.equal(g.player.overdrive, 2, "Tinker turret shot grants exactly +2 Overdrive");
    assert.ok((g.player.turretOverdriveIcd ?? 0) > 0.3, "Tinker turret Overdrive enters 0.5s ICD");

    // Standing within 128px of turret boosts Điện Năng regen by +40%
    g.spawner.enemies.length = 0;
    (g as unknown as { hitstop: number }).hitstop = 0;
    g.player.stamina = 40;
    g.player.staminaRegenDelay = 0;
    for (let i = 0; i < 10; i++) g.step(0.05);
    const nearGain = g.player.stamina - 40;
    g.turrets.length = 0;
    g.player.tinkerTurretHaste = false;
    (g as unknown as { hitstop: number }).hitstop = 0;
    g.player.stamina = 40;
    g.player.staminaRegenDelay = 0;
    for (let i = 0; i < 10; i++) g.step(0.05);
    const farGain = g.player.stamina - 40;
    assert.ok(
      nearGain > farGain * 1.35,
      `Tinker near-turret regen (+40% = ${nearGain.toFixed(2)}) clearly beats base regen (${farGain.toFixed(2)})`
    );
  }

  // 6. Chroma Ranger: Tập Trung 120 (+3/lv), [E] costs 16 (+10 Q), LMB grants +3.5 Q, 3-hit Điểm Yếu refunds +15 TT & +8 Q
  {
    const g = makeGame(makeMockCanvas, "chroma_ranger");
    assert.equal(g.player.maxStamina, 120, "Ranger starts with 120 Tập Trung");
    const target = spawnTarget(g, g.player.x + 64, g.player.y, 1200);
    g.player.stamina = 120;
    g.player.overdrive = 0;
    g.player.skillCd = 0;
    g.combat.performSkillE(getCtx(g, { x: target.x, y: target.y }));
    assert.equal(g.player.stamina, 104, "Ranger [E] spends 16 Tập Trung");
    assert.equal(g.player.overdrive, 10, "Ranger [E] grants +10 Overdrive");

    // 3rd hit on same target pops Điểm Yếu Sắc Độ -> +15 TT & +8 Q
    g.projectiles.length = 0;
    target.x = g.player.x + 44;
    target.y = g.player.y;
    g.player.aimAngle = 0;
    g.player.rangerMarkTargetUid = target.uid;
    g.player.rangerMarkStacks = 2;
    g.player.rangerMarkTimer = 4.0;
    g.player.rangerTwinShotReady = false;
    g.player.stamina = 50;
    g.player.overdrive = 0;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    const rCtx = getCtx(g, { x: target.x, y: target.y });
    rCtx.aimAngle = 0;
    g.combat.performPrimaryAttack(rCtx);
    for (let i = 0; i < 20; i++) g.combat.update(rCtx, 0.02);
    assert.ok(g.player.stamina >= 65, `Ranger 3-hit Điểm Yếu refunds +15 Tập Trung (got ${g.player.stamina})`);
    assert.ok(
      g.player.overdrive >= 11.4,
      `Ranger LMB (+3.5) + Điểm Yếu (+8) grants >= 11.5 Overdrive (got ${g.player.overdrive})`
    );
  }

  // 7. v4.7.2 Energy Curve: Walking = 0 drain, Safe Town Sprint = 0 drain + 2x regen, Explore = 50% drain + 1.5x regen, Combat = 100% rebalanced drain + short sprint release delay + level scaling
  {
    const g = makeGame(makeMockCanvas, "chroma_mage");

    // 7a. Normal walking NEVER drains energy & regens actively (1.5x out of combat = 33/s)
    g.player.stamina = 100;
    g.player.staminaRegenDelay = 0;
    g.keys.add("KeyD");
    for (let i = 0; i < 10; i++) g.step(0.05); // 0.5s normal walk
    assert.equal(g.player.sprinting, false, "Normal walking does not sprint");
    assert.ok(
      g.player.stamina >= 116,
      `Normal walking drains 0 and regens at 1.5x explore rate (+16.5 ML in 0.5s, got ${g.player.stamina.toFixed(2)})`
    );
    g.keys.delete("KeyD");

    // 7b. Out-of-combat open-world sprint drains only 50% (Mage 4.5 * 0.5 = 2.25/s -> ~1.125 ML in 0.5s) & short <=0.25s delay
    g.player.stamina = 150;
    g.player.staminaRegenDelay = 0;
    g.keys.add("KeyD");
    g.keys.add("ShiftLeft");
    for (let i = 0; i < 10; i++) g.step(0.05);
    assert.equal(g.player.sprinting, true, "Explore sprint activates cleanly");
    assert.ok(
      g.player.stamina < 149.2 && g.player.stamina > 148.4,
      `Explore sprint drains 50% of Mage sprintPerSec (2.25/s -> ~148.88, got ${g.player.stamina.toFixed(2)})`
    );
    assert.ok(g.player.staminaRegenDelay <= 0.26, `Explore sprint release delay capped <= 0.25s (got ${g.player.staminaRegenDelay})`);
    assert.equal(g.player.exhausted, false, "Sprint never triggers exhausted slow-walk");
    g.keys.delete("KeyD");
    g.keys.delete("ShiftLeft");
    const afterExploreSprint = g.player.stamina;
    for (let i = 0; i < 4; i++) g.step(0.05); // 0.20s inside 0.25s delay
    assert.equal(g.player.stamina, afterExploreSprint, "Resource waits for short sprint-release delay before regen");
    for (let i = 0; i < 11; i++) g.step(0.05); // 0.05s finish delay + 0.50s explore regen (+16.5 ML -> hits 150 cap)
    assert.equal(g.player.stamina, 150, "Explore regen (1.5x) rapidly tops off resource after releasing sprint");

    // 7c. Active combat sprint drains 100% of rebalanced sprintPerSec (Mage 4.5/s -> ~2.25 ML in 0.5s) & <=0.30s release delay
    const aggroMob = spawnTarget(g, g.player.x + 120, g.player.y, 800);
    aggroMob.state = "aggro";
    g.player.stamina = 150;
    g.player.staminaRegenDelay = 0;
    g.keys.add("KeyD");
    g.keys.add("ShiftLeft");
    for (let i = 0; i < 10; i++) g.step(0.05);
    assert.ok(
      g.player.stamina < 148.2 && g.player.stamina > 147.2,
      `Combat sprint drains 100% of rebalanced Mage sprintPerSec (4.5/s -> ~147.75, got ${g.player.stamina.toFixed(2)})`
    );
    assert.ok(g.player.staminaRegenDelay <= 0.31, `Combat sprint release delay capped <= 0.30s (got ${g.player.staminaRegenDelay})`);
    g.keys.delete("KeyD");
    g.keys.delete("ShiftLeft");
    const afterCombatSprint = g.player.stamina;
    g.player.stamina = 100;
    g.player.staminaRegenDelay = 0.3;
    for (let i = 0; i < 16; i++) g.step(0.05); // 0.3s delay + 0.5s combat regen (22/s * 0.5 = +11 ML)
    assert.ok(
      g.player.stamina >= 110.5 && g.player.stamina <= 111.5,
      `Combat regen recovers at 1.0x base rate after 0.30s delay (got ${(g.player.stamina - 100).toFixed(2)}, afterSprint=${afterCombatSprint.toFixed(2)})`
    );
    g.spawner.enemies.length = 0;

    // 7d. Safe Town sprint is 100% FREE (0 drain) & still regenerates at 2.0x speed even while sprinting!
    g.fastTravelToMap("town");
    (g as unknown as { mapLoadingTimer: number; hitstop: number }).mapLoadingTimer = 0;
    (g as unknown as { mapLoadingTimer: number; hitstop: number }).hitstop = 0;
    g.player.stamina = 80;
    g.player.staminaRegenDelay = 0;
    g.keys.add("KeyD");
    g.keys.add("ShiftLeft");
    for (let i = 0; i < 10; i++) g.step(0.05); // 0.5s sprinting in Safe Town -> +22 * 2.0 * 0.5 = +22 ML!
    assert.equal(g.player.sprinting, true, "Safe Town sprint stays active with 0 drain");
    assert.ok(
      g.player.stamina >= 101.5,
      `Safe Town sprint is FREE and regenerates at 2.0x speed (80 -> ~102, got ${g.player.stamina.toFixed(2)})`
    );
    g.keys.delete("KeyD");
    g.keys.delete("ShiftLeft");

    // 7e. Level scaling grows maxStamina smoothly by perLevel
    g.player.level = 10;
    g.recalcPlayerStats(false);
    assert.equal(g.player.maxStamina, 150 + 9 * 4, "Mage max Ma Lực scales by +4/level (Lv.10 = 186)");
  }

  // 8. Static UI/CSS integration checks (HUD dynamic resource bar, MobileTouchUI low-res, zero forced walk auto-sprint, zero mobile hide of .st-bar)
  const hudSrc = fs.readFileSync(path.resolve("src/ui/HUD.ts"), "utf8");
  const touchSrc = fs.readFileSync(path.resolve("src/ui/MobileTouchUI.ts"), "utf8");
  const hudCss = fs.readFileSync(path.resolve("src/ui/hudPreGameRedesign.css"), "utf8");
  assert.ok(hudSrc.includes("res.barGradient") && hudSrc.includes("res.shortTag"), "HUD themes resource bar dynamically per class");
  assert.ok(hudSrc.includes("res.overdriveGain.specialDesc"), "HUD tooltips show per-class Overdrive [Q] sources");
  assert.ok(touchSrc.includes("is-low-res"), "MobileTouchUI reflects low-resource state on Dash & Skill buttons");
  assert.ok(!touchSrc.includes("joyMaxR * 0.84"), "MobileTouchUI never forces hidden auto-sprint drain on normal joystick walk");
  assert.ok(!hudCss.includes(".hud-bar-line:has(.st-bar)"), "Mobile HUD keeps Class Resource Bar visible");
  assert.equal(getClassDef("pixel_tinker").resource.name, "Điện Năng");

  return "PASS · Suite 58: v4.7.2 Rebalanced 5-Class Resource System (Walk=0, Safe Town Free Sprint, Explore 50% Drain, Level Scaling & Overdrive [Q])";
}
