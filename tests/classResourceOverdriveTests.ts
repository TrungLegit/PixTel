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
  // 1. Verify all 5 classes have distinct, fully specified ClassResourceProfile & Overdrive tables
  const expectedProfiles: Record<
    ClassId,
    {
      name: string;
      shortTag: string;
      max: number;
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
      regenPerSec: 18,
      regenDelay: 0.9,
      dash: 20,
      sprintPerSec: 12,
      charge: 22,
      skillE: 18,
      skillE2: 10,
      odLmb: 4,
      odE: 10,
      odSpecial: 5,
    },
    chroma_mage: {
      name: "Ma Lực",
      shortTag: "ML",
      max: 140,
      regenPerSec: 14,
      regenDelay: 1.0,
      dash: 22,
      sprintPerSec: 14,
      charge: 24,
      skillE: 30,
      skillE2: 0,
      odLmb: 3,
      odE: 12,
      odSpecial: 8,
    },
    bit_rogue: {
      name: "Nội Năng",
      shortTag: "NN",
      max: 100,
      regenPerSec: 28,
      regenDelay: 0.5,
      dash: 15,
      sprintPerSec: 10,
      charge: 20,
      skillE: 25,
      skillE2: 0,
      odLmb: 3,
      odE: 8,
      odSpecial: 10,
    },
    pixel_tinker: {
      name: "Điện Năng",
      shortTag: "ĐN",
      max: 120,
      regenPerSec: 16,
      regenDelay: 0.85,
      dash: 20,
      sprintPerSec: 12,
      charge: 25,
      skillE: 32,
      skillE2: 0,
      odLmb: 3,
      odE: 10,
      odSpecial: 2,
    },
    chroma_ranger: {
      name: "Tập Trung",
      shortTag: "TT",
      max: 110,
      regenPerSec: 20,
      regenDelay: 0.7,
      dash: 16,
      sprintPerSec: 11,
      charge: 22,
      skillE: 20,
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

  // 2. Prism Knight: Thể Lực 120, E costs 18 (+10 Q), E2 costs 10, 5 Quang Năng refunds +15 TL, Parry & Shield Wall grant +5 Q
  {
    const g = makeGame(makeMockCanvas, "prism_knight");
    assert.equal(g.player.maxStamina, 120, "Knight starts with 120 max Thể Lực");
    assert.equal(g.player.stamina, 120);
    g.player.overdrive = 0;

    // Insufficient resource blocks Dash cleanly without exhaustion
    g.player.stamina = 10;
    g.player.dashCd = 0;
    g.combat.performDash(getCtx(g), 1, 0);
    assert.equal(g.player.dashing, 0, "Knight Dash blocked when Thể Lực < 20");
    assert.equal(g.player.exhausted, false, "Low resource never triggers turtle-walk exhaustion");

    // Dash at 120 spends 20 TL & sets 0.9s regenDelay
    g.player.stamina = 120;
    g.combat.performDash(getCtx(g), 1, 0);
    assert.ok(g.player.dashing > 0, "Knight Dash executes with >= 20 Thể Lực");
    assert.equal(g.player.stamina, 100, "Knight Dash spends 20 Thể Lực");
    assert.equal(g.player.staminaRegenDelay, 0.9, "Knight Dash sets 0.9s regenDelay");

    // [E] spends 18 TL and grants +10 Overdrive; [E2] spends 10 TL
    const target = spawnTarget(g, g.player.x + 28, g.player.y);
    g.player.stamina = 100;
    g.player.overdrive = 0;
    g.player.skillCd = 0;
    g.combat.performSkillE(getCtx(g, { x: target.x, y: target.y }));
    assert.equal(g.player.stamina, 82, "Knight [E] spends 18 Thể Lực");
    assert.equal(g.player.overdrive, 10, "Knight [E] grants +10 Overdrive");
    g.player.skillRecastLockout = 0;
    g.combat.performSkillE(getCtx(g, { x: target.x, y: target.y }));
    assert.equal(g.player.stamina, 72, "Knight [E2] Recast spends 10 Thể Lực");

    // 5th Quang Năng refunds exact +15 TL & Shield Parry grants exact +5 Overdrive
    g.player.dashing = 0;
    g.player.perfectDashWindow = 0;
    g.player.knightPrismStacks = 4;
    g.player.stamina = 50;
    g.player.overdrive = 20;
    g.player.shieldTime = 0.5;
    g.player.invuln = 0;
    g.combat.damagePlayer(getCtx(g), 30, g.player.x + 14, g.player.y);
    assert.equal(g.player.knightPrismStacks, 5, "Parry adds 5th Quang Năng stack");
    assert.equal(g.player.stamina, 65, `Knight 5/5 Quang Năng refunds exact +15 Thể Lực (got ${g.player.stamina})`);
    assert.equal(g.player.overdrive, 25, "Knight Parry grants exact +5 Overdrive");
  }

  // 3. Chroma Mage: Ma Lực 140, [E] costs 30 (+12 Q), Elemental Reaction refunds +12 ML & +8 Q
  {
    const g = makeGame(makeMockCanvas, "chroma_mage");
    assert.equal(g.player.maxStamina, 140, "Mage starts with 140 Ma Lực");
    const target = spawnTarget(g, g.player.x + 48, g.player.y, 1200);
    g.player.stamina = 140;
    g.player.overdrive = 0;
    g.player.skillCd = 0;
    g.combat.performSkillE(getCtx(g, { x: target.x, y: target.y }));
    assert.equal(g.player.stamina, 110, "Mage [E] spends 30 Ma Lực");
    assert.equal(g.player.overdrive, 12, "Mage [E] grants +12 Overdrive");

    // Trigger 2-element reaction (target has ice, Mage hits with fire) -> +12 ML & +8 Q (+3 LMB Q)
    target.element = "ice";
    target.elementTime = 6.0;
    g.player.stamina = 60;
    g.player.overdrive = 0;
    g.combat.damageEnemy(getCtx(g), target, 20, false, "hit-fire", "fire", 0, 0, 0.5, false, "light");
    assert.ok(g.player.stamina >= 72, `Mage Reaction passive refunds >= +12 Ma Lực (got ${g.player.stamina})`);
    assert.ok(g.player.overdrive >= 11, `Mage LMB (+3) + Reaction (+8) grants >= 11 Overdrive (got ${g.player.overdrive})`);
  }

  // 4. Bit Rogue: Nội Năng 100 (fast 28/s regen, 0.5s delay), [E] costs 25 (+8 Q), [E2] costs 0, 3-stack Void Mark pop refunds +15 NN & +10 Q
  {
    const g = makeGame(makeMockCanvas, "bit_rogue");
    assert.equal(g.player.maxStamina, 100, "Rogue starts with 100 Nội Năng");
    const target = spawnTarget(g, g.player.x + 28, g.player.y, 1200);
    g.player.stamina = 100;
    g.player.overdrive = 0;
    g.player.skillCd = 0;
    g.combat.performSkillE(getCtx(g, { x: target.x, y: target.y }));
    assert.equal(g.player.stamina, 75, "Rogue [E] spends 25 Nội Năng");
    assert.equal(g.player.overdrive, 8, "Rogue [E] grants +8 Overdrive");

    // [E2] Recast is FREE (0 Nội Năng) even at 0 NN!
    g.player.stamina = 0;
    g.player.skillRecastLockout = 0;
    const anchorX = g.player.skillRecastAnchorX!;
    g.combat.performSkillE(getCtx(g));
    assert.equal(Math.round(g.player.x), Math.round(anchorX), "Rogue [E2] Shadow Return succeeds at 0 Nội Năng");
    assert.equal(g.player.stamina, 0, "Rogue [E2] spends 0 Nội Năng");

    // N3 detonate 3 Void Marks refunds +15 NN & +10 Overdrive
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
    assert.ok(g.player.stamina >= 45, `Rogue Void Mark detonation refunds +15 Nội Năng (got ${g.player.stamina})`);
    assert.ok(g.player.overdrive >= 13, `Rogue N3 (+3) + 3-Mark Pop (+10) grants >= 13 Overdrive (got ${g.player.overdrive})`);
  }

  // 5. Pixel Tinker: Điện Năng 120, [E] costs 32 (+10 Q), Turret shot grants +2 Q (0.5s ICD, no LMB double-grant), standing near Turret boosts regen by +40%
  {
    const g = makeGame(makeMockCanvas, "pixel_tinker");
    assert.equal(g.player.maxStamina, 120, "Tinker starts with 120 Điện Năng");
    const target = spawnTarget(g, g.player.x + 80, g.player.y, 1200);
    g.player.stamina = 120;
    g.player.overdrive = 0;
    g.player.skillCd = 0;
    g.combat.performSkillE(getCtx(g, { x: g.player.x + 36, y: g.player.y }));
    assert.equal(g.player.stamina, 88, "Tinker [E] spends 32 Điện Năng");
    assert.equal(g.player.overdrive, 10, "Tinker [E] grants +10 Overdrive");
    assert.equal(g.turrets.length, 1, "Tinker [E] deploys a turret");

    // Turret fires once -> +2 Overdrive (with 0.5s ICD)
    g.player.overdrive = 0;
    g.player.turretOverdriveIcd = 0;
    g.turrets[0]!.fireCd = 0;
    g.combat.update(getCtx(g), 0.05);
    assert.equal(g.player.overdrive, 2, "Tinker turret shot grants exactly +2 Overdrive");
    assert.ok((g.player.turretOverdriveIcd ?? 0) > 0.3, "Tinker turret Overdrive enters 0.5s ICD");

    // Standing within 128px of turret boosts Điện Năng regen by +40% (16 * 1.4 = 22.4/s vs 16/s)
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

  // 6. Chroma Ranger: Tập Trung 110, [E] costs 20 (+10 Q), LMB grants +3.5 Q, 3-hit Điểm Yếu refunds +12 TT & +8 Q
  {
    const g = makeGame(makeMockCanvas, "chroma_ranger");
    assert.equal(g.player.maxStamina, 110, "Ranger starts with 110 Tập Trung");
    const target = spawnTarget(g, g.player.x + 64, g.player.y, 1200);
    g.player.stamina = 110;
    g.player.overdrive = 0;
    g.player.skillCd = 0;
    g.combat.performSkillE(getCtx(g, { x: target.x, y: target.y }));
    assert.equal(g.player.stamina, 90, "Ranger [E] spends 20 Tập Trung");
    assert.equal(g.player.overdrive, 10, "Ranger [E] grants +10 Overdrive");

    // 3rd hit on same target pops Điểm Yếu Sắc Độ -> +12 TT & +8 Q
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
    assert.ok(g.player.stamina >= 62, `Ranger 3-hit Điểm Yếu refunds +12 Tập Trung (got ${g.player.stamina})`);
    assert.ok(
      g.player.overdrive >= 11.4,
      `Ranger LMB (+3.5) + Điểm Yếu (+8) grants >= 11.5 Overdrive (got ${g.player.overdrive})`
    );
  }

  // 7. Sprint drain respects regenDelay & never triggers sluggish exhaustion
  {
    const g = makeGame(makeMockCanvas, "chroma_mage");
    g.player.stamina = 140;
    g.player.staminaRegenDelay = 0;
    g.keys.add("KeyD");
    g.keys.add("ShiftLeft");
    for (let i = 0; i < 10; i++) g.step(0.05);
    assert.ok(g.player.stamina < 134 && g.player.stamina > 132, `Mage sprint drains 14/s (got ${g.player.stamina.toFixed(2)})`);
    assert.ok(g.player.staminaRegenDelay >= 0.95, "Sprint refreshes Mage 1.0s regenDelay");
    assert.equal(g.player.exhausted, false, "Sprint never triggers exhausted slow-walk");
    g.keys.delete("KeyD");
    g.keys.delete("ShiftLeft");
    const afterSprint = g.player.stamina;
    for (let i = 0; i < 10; i++) g.step(0.05); // 0.5s: still inside 1.0s regenDelay
    assert.equal(g.player.stamina, afterSprint, "Resource does not regen before regenDelay expires");
    for (let i = 0; i < 20; i++) g.step(0.05); // 0.5s finishes delay + 0.5s regens 7 ML
    assert.ok(g.player.stamina >= afterSprint + 6.5, `Mage regens 14/s after delay (got ${(g.player.stamina - afterSprint).toFixed(2)})`);
  }

  // 8. Static UI/CSS integration checks (HUD dynamic resource bar, MobileTouchUI low-res, zero mobile hide of .st-bar)
  const hudSrc = fs.readFileSync(path.resolve("src/ui/HUD.ts"), "utf8");
  const touchSrc = fs.readFileSync(path.resolve("src/ui/MobileTouchUI.ts"), "utf8");
  const hudCss = fs.readFileSync(path.resolve("src/ui/hudPreGameRedesign.css"), "utf8");
  assert.ok(hudSrc.includes("res.barGradient") && hudSrc.includes("res.shortTag"), "HUD themes resource bar dynamically per class");
  assert.ok(hudSrc.includes("res.overdriveGain.specialDesc"), "HUD tooltips show per-class Overdrive [Q] sources");
  assert.ok(touchSrc.includes("is-low-res"), "MobileTouchUI reflects low-resource state on Dash & Skill buttons");
  assert.ok(!hudCss.includes(".hud-bar-line:has(.st-bar)"), "Mobile HUD keeps Class Resource Bar visible");
  assert.equal(getClassDef("pixel_tinker").resource.name, "Điện Năng");

  return "PASS · Suite 58: v4.5.3 5-Class Resource System (TL/ML/NN/ĐN/TT), Sprint/Dash/Charge/E/E2 Costs, Passive Refunds & Per-Class Overdrive [Q]";
}
