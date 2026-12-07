import assert from "node:assert/strict";
import { CLASSES, getClassDef } from "../src/data/classes";
import { ITEMS } from "../src/data/items";
import { PixTelOpenWorldGame } from "../src/game";
import type { CombatContext } from "../src/systems/combat";
import type { ClassId } from "../src/data/types";
import type { EnemyEntity } from "../src/world/entities";

type MockCanvasFactory = () => unknown;

function makeGame(makeMockCanvas: MockCanvasFactory, classId: ClassId): PixTelOpenWorldGame {
  const g = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: () => {},
    onBossVictory: () => {},
  });
  g.startNewGame(classId, false, `Rework_${classId}`, false);
  g.discoveredMapIds.add("meadow");
  g.fastTravelToMap("meadow");
  g.player.invuln = 0;
  return g;
}

function getCombatCtx(
  g: PixTelOpenWorldGame,
  skillTarget?: { x: number; y: number }
): CombatContext {
  const ctx = (
    g as unknown as { _makeCombatContext: (t?: { x: number; y: number }) => CombatContext }
  )._makeCombatContext(skillTarget);
  ctx.safeZone = false;
  ctx.onBossLockTrigger = undefined;
  return ctx;
}

let nextDummyUid = 900001;

function spawnTarget(
  g: PixTelOpenWorldGame,
  x: number,
  y: number,
  opts?: { hp?: number; isBoss?: boolean; shield?: number; atk?: number }
): EnemyEntity {
  const hp = opts?.hp ?? 5000;
  const shield = opts?.shield ?? 0;
  const e: EnemyEntity = {
    uid: nextDummyUid++,
    defId: opts?.isBoss ? "boss_xing_warden" : "null_slime",
    biome: "meadow",
    x,
    y,
    homeX: x,
    homeY: y,
    radius: 12,
    hp,
    maxHp: hp,
    atk: opts?.atk ?? 40,
    def: 10,
    spd: 42,
    level: 5,
    facing: -1,
    facingDir: "left",
    walkTime: 0,
    hitFlash: 0,
    invuln: 0,
    state: "aggro",
    patrolTargetX: x,
    patrolTargetY: y,
    patrolWait: 0,
    aiTimer: 1.5,
    specialTimer: 3.0,
    phase: 1,
    isBoss: Boolean(opts?.isBoss),
    isWorldBoss: false,
    bleachShield: shield,
    maxBleachShield: shield,
    shieldRegenTimer: 0,
    element: null,
    elementTime: 0,
    reactionIcd: 0,
    burnTime: 0,
    burnTick: 0,
    slowTime: 0,
    slowPct: 0,
    poisonTime: 0,
    poisonTick: 0,
    rootTime: 0,
    stunTime: 0,
    airborneTime: 0,
    tauntTime: 0,
    tauntTargetId: undefined,
    voidMarkStacks: 0,
    voidMarkTimer: 0,
    rogueDeathMarkTime: 0,
    rogueDeathMarkDamage: 0,
    weakenTime: 0,
    weakenPct: 0,
    rangerMarkStacks: 0,
    vulnTime: 0,
    critVulnTime: 0,
    normalAmpTime: 0,
    disruptTime: 0,
    blightDecayTime: 0,
    chromaSlowBonusTime: 0,
    enrageBuffTime: 0,
    guardTime: 0,
    dashTime: 0,
    dashVx: 0,
    dashVy: 0,
    animKind: "idle",
    animTime: 0,
    animDuration: 0,
    animAngle: 0,
    animImpactDone: false,
    weakPointActive: false,
    weakPointAngle: undefined,
    weakPointIcd: 0,
  };
  g.spawner.enemies.push(e);
  return e;
}

export function runClassReworkTests(makeMockCanvas: MockCanvasFactory): string {
  // =========================================================================
  // 1. MMORPG Power Budget baseStats, uiBars, DPS Ordering & statGrowth
  // =========================================================================
  const expectedBase: Record<
    ClassId,
    {
      hp: number;
      def: number;
      atk: number;
      crit: number;
      critMult: number;
      atkCooldown: number;
      skillCooldown: number;
      dashCooldown: number;
      spd: number;
      dps: number;
      uiBars: { hp: number; atk: number; spd: number };
      growth: { hp: number; atk: number; def: number; crit: number };
    }
  > = {
    prism_knight: {
      hp: 165,
      def: 8,
      atk: 13,
      crit: 8,
      critMult: 1.75,
      atkCooldown: 0.36,
      skillCooldown: 4.2,
      dashCooldown: 1.3,
      spd: 102,
      dps: 38.3,
      uiBars: { hp: 5, atk: 3, spd: 2 },
      growth: { hp: 22, atk: 1.8, def: 1.4, crit: 0.2 },
    },
    pixel_tinker: {
      hp: 125,
      def: 5,
      atk: 12,
      crit: 10,
      critMult: 1.8,
      atkCooldown: 0.28,
      skillCooldown: 4.5,
      dashCooldown: 1.2,
      spd: 108,
      dps: 46.3,
      uiBars: { hp: 4, atk: 3, spd: 3 },
      growth: { hp: 16, atk: 2.0, def: 0.9, crit: 0.3 },
    },
    chroma_mage: {
      hp: 100,
      def: 2,
      atk: 16,
      crit: 12,
      critMult: 1.85,
      atkCooldown: 0.36,
      skillCooldown: 4.0,
      dashCooldown: 1.25,
      spd: 106,
      dps: 49.0,
      uiBars: { hp: 2, atk: 5, spd: 3 },
      growth: { hp: 12, atk: 2.8, def: 0.5, crit: 0.4 },
    },
    chroma_ranger: {
      hp: 102,
      def: 2,
      atk: 13,
      crit: 18,
      critMult: 1.95,
      atkCooldown: 0.26,
      skillCooldown: 4.2,
      dashCooldown: 1.05,
      spd: 116,
      dps: 58.6,
      uiBars: { hp: 2, atk: 5, spd: 4 },
      growth: { hp: 13, atk: 2.3, def: 0.5, crit: 0.7 },
    },
    bit_rogue: {
      hp: 95,
      def: 2,
      atk: 13,
      crit: 22,
      critMult: 2.0,
      atkCooldown: 0.26,
      skillCooldown: 3.8,
      dashCooldown: 0.95,
      spd: 122,
      dps: 61.0,
      uiBars: { hp: 1, atk: 5, spd: 5 },
      growth: { hp: 11, atk: 2.4, def: 0.5, crit: 0.8 },
    },
  };

  assert.equal(CLASSES.length, 5, "Exactly 5 classes exist");
  const computedDps: Record<string, number> = {};
  for (const cls of CLASSES) {
    const exp = expectedBase[cls.id];
    assert.equal(cls.baseStats.hp, exp.hp, `${cls.id} base HP`);
    assert.equal(cls.baseStats.def, exp.def, `${cls.id} base DEF`);
    assert.equal(cls.baseStats.atk, exp.atk, `${cls.id} base ATK`);
    assert.equal(cls.baseStats.crit, exp.crit, `${cls.id} base Crit`);
    assert.equal(cls.baseStats.critMult, exp.critMult, `${cls.id} base CritMult`);
    assert.equal(cls.baseStats.atkCooldown, exp.atkCooldown, `${cls.id} atkCooldown`);
    assert.equal(cls.baseStats.skillCooldown, exp.skillCooldown, `${cls.id} skillCooldown`);
    assert.equal(cls.baseStats.dashCooldown, exp.dashCooldown, `${cls.id} dashCooldown`);
    assert.equal(cls.baseStats.spd, exp.spd, `${cls.id} SPD`);
    assert.deepEqual(cls.uiBars, exp.uiBars, `${cls.id} uiBars`);
    assert.deepEqual(cls.statGrowth, exp.growth, `${cls.id} statGrowth`);
    assert.ok(cls.passive?.name && cls.passive?.desc, `${cls.id} defines Class Passive`);

    const autoDps =
      (cls.baseStats.atk * (1 + (cls.baseStats.crit / 100) * (cls.baseStats.critMult - 1))) /
      cls.baseStats.atkCooldown;
    computedDps[cls.id] = autoDps;
    assert.ok(
      Math.abs(autoDps - exp.dps) <= 0.15,
      `${cls.id} base auto DPS=${autoDps.toFixed(1)} matches target ${exp.dps}`
    );

    // Verify Lv.1 -> Lv.20 statGrowth scaling via recalculatePlayerStats()
    const g = makeGame(makeMockCanvas, cls.id);
    g.inv.equipment.weapon = null;
    g.inv.equipment.helmet = null;
    g.inv.equipment.armor = null;
    g.inv.equipment.accessory = null;
    g.player.level = 1;
    g.recalcPlayerStats(true);
    const lv1 = {
      hp: g.player.maxHp,
      atk: g.player.atk,
      def: g.player.def,
      crit: g.player.crit,
    };
    g.player.level = 20;
    g.recalcPlayerStats(true);
    const lv20 = {
      hp: g.player.maxHp,
      atk: g.player.atk,
      def: g.player.def,
      crit: g.player.crit,
    };
    assert.equal(lv20.hp - lv1.hp, Math.round(19 * exp.growth.hp), `${cls.id} Lv.20 HP growth`);
    assert.equal(lv20.atk - lv1.atk, Math.round(19 * exp.growth.atk), `${cls.id} Lv.20 ATK growth`);
    assert.equal(lv20.def - lv1.def, Math.round(19 * exp.growth.def), `${cls.id} Lv.20 DEF growth`);
    assert.ok(
      Math.abs(lv20.crit - lv1.crit - 19 * exp.growth.crit) < 0.05,
      `${cls.id} Lv.20 Crit growth (${(lv20.crit - lv1.crit).toFixed(2)} vs ${(19 * exp.growth.crit).toFixed(2)})`
    );
  }
  assert.ok(
    computedDps.bit_rogue > computedDps.chroma_ranger &&
      computedDps.chroma_ranger > computedDps.chroma_mage &&
      computedDps.chroma_mage > computedDps.pixel_tinker &&
      computedDps.pixel_tinker > computedDps.prism_knight,
    "MMORPG Power Budget DPS hierarchy preserved: Rogue > Ranger > Mage > Tinker > Knight"
  );

  // =========================================================================
  // 2. Prism Knight — Passive (5 Quang Năng), N3 Slow/Taunt, Hold Leap Airborne,
  //    E Shield Wall + Recast E2 DEF Beam, Q Pháo Đài Cầu Vồng (+35% DEF + Taunt)
  // =========================================================================
  {
    const g = makeGame(makeMockCanvas, "prism_knight");
    g.spawner.enemies.length = 0;
    const boss = spawnTarget(g, g.player.x + 28, g.player.y, { hp: 8000, isBoss: true, shield: 500, atk: 50 });
    g.player.aimAngle = 0;
    const supportEvents: Array<{ kind: string; amount: number }> = [];
    const ctx = getCombatCtx(g);
    ctx.onCoopPartySupport = (ev) => supportEvents.push({ kind: ev.kind, amount: ev.amount });

    // Build 5 Quang Năng stacks (5 hits) -> 6th hit consumes 5 stacks for Prism burst + 20% White Armor shred + 8% MaxHP Shield!
    for (let i = 0; i < 5; i++) {
      g.player.atkCd = 0;
      g.player.nextAttackTime = 0;
      g.combat.performPrimaryAttack(ctx);
    }
    assert.equal(g.player.knightPrismStacks, 5, "Knight builds up to 5 Quang Năng stacks on hits");
    // N3 should have applied 25% slow & taunt!
    assert.ok(boss.slowTime > 0 && (boss.slowPct ?? 0) >= 0.24, "Knight N3 slows target by 25%");
    assert.ok((boss.tauntTime ?? 0) > 1.5, "Knight N3 taunts hit enemy");

    const shieldBeforeBurst = boss.bleachShield;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    g.combat.performPrimaryAttack(ctx);
    assert.equal(g.player.knightPrismStacks, 0, "6th hit consumes 5 Quang Năng stacks");
    assert.ok(boss.bleachShield <= shieldBeforeBurst - 90, "5-stack Prism burst shreds >=20% White Armor");
    assert.ok((g.player.shieldHp ?? 0) >= Math.round(g.player.maxHp * 0.08), "5-stack Prism burst grants >=8% MaxHP shield");
    assert.ok(supportEvents.some((ev) => ev.kind === "shield"), "Knight Prism burst broadcasts Co-op party shield");

    // Hold-LMB Thánh Kiếm Phá Địa: leaps & knocks up target airborne 0.8s
    boss.x = g.player.x + 48;
    boss.stunTime = 0;
    boss.airborneTime = 0;
    g.player.stamina = 100;
    g.combat.performChargedAttack(ctx, false);
    assert.ok((boss.airborneTime ?? 0) >= 0.75 && boss.stunTime >= 0.75, "Knight Hold-LMB knocks enemy airborne for 0.8s");

    // [E] Xung Kích Khiên Lăng Kính: stuns 1st target 1.0s, erects 1.2s Shield Wall blocking enemy projectile, opens Recast E2 DEF Beam!
    boss.x = g.player.x + 42;
    boss.stunTime = 0;
    g.player.skillCd = 0;
    g.player.knightPrismStacks = 0;
    g.combat.performSkillE(ctx);
    assert.ok(boss.stunTime >= 0.95, "Knight [E] stuns 1st target for 1.0s");
    assert.ok((g.player.shieldWallTime ?? 0) >= 1.1, "Knight [E] erects 1.2s directional Shield Wall");
    assert.equal(g.player.skillRecastKind, "knight_prism_beam", "Knight [E] opens E2 Prism Beam recast");

    // Spawn incoming frontal enemy projectile -> Shield Wall blocks it & grants +1 Quang Năng!
    const stacksBeforeBlock = g.player.knightPrismStacks ?? 0;
    g.projectiles.push({
      uid: 777001,
      owner: "enemy",
      x: g.player.x + 18,
      y: g.player.y - 4,
      vx: -180,
      vy: 0,
      angle: Math.PI,
      radius: 4,
      damage: 40,
      crit: false,
      pierce: 0,
      life: 0,
      maxLife: 1.0,
      preset: "proj-void",
      hitSet: new Set(),
    });
    g.combat.update(ctx, 0.05);
    assert.equal(
      g.projectiles.some((p) => p.uid === 777001),
      false,
      "Knight Shield Wall intercepts frontal enemy projectile"
    );
    assert.equal(g.player.knightPrismStacks, stacksBeforeBlock + 1, "Blocking projectile grants +1 Quang Năng");

    // Wait past 0.14s lockout & press [E] again -> Recast E2 fires DEF-scaled Prism Beam!
    g.combat.update(ctx, 0.2);
    const hpBeforeE2 = boss.hp;
    g.combat.performSkillE(ctx);
    assert.ok(!g.player.skillRecastKind, "Recast [E2] consumes recast state");
    assert.ok(boss.hp < hpBeforeE2, "Knight Recast [E2] Prism Beam damages enemies along aim line");

    // [Q] Pháo Đài Cầu Vồng (5s sanctuary): taunts Boss, grants +35% DEF & light CC resist!
    g.hazards.length = 0;
    boss.tauntTime = 0;
    g.player.overdrive = 100;
    g.combat.performUltimateQ(ctx);
    assert.ok(g.hazards.some((h) => h.kind === "prism_fortress"), "Knight [Q] deploys prism_fortress sanctuary");
    assert.ok((boss.tauntTime ?? 0) >= 4.5, "Pháo Đài Cầu Vồng taunts Boss");
    assert.ok((g.player.fortressDefBuffTime ?? 0) > 1.0, "Pháo Đài Cầu Vồng grants +35% DEF buff");
    assert.ok((g.player.fortressCcResistTime ?? 0) > 1.0, "Pháo Đài Cầu Vồng grants light CC resist");
    // Verify Bleach debuff is resisted while inside Fortress!
    g.player.bleachDebuffTime = 0;
    g.player.invuln = 0;
    g.player.shieldTime = 0;
    g.combat.damagePlayer(ctx, 25, boss.x, boss.y, true);
    assert.equal(g.player.bleachDebuffTime, 0, "Pháo Đài Cầu Vồng resists Bleach/light CC");
  }

  // =========================================================================
  // 3. Chroma Mage — LMB Cycle (Fire -> Ice -> Volt), Resonance Passive (-0.5s E, +10% SPD),
  //    Hold-LMB Aura Spread, E Gravity Well (0.4s Pull + 1.2s Root), Q 5-Wave Eclipse + Sanctuary
  // =========================================================================
  {
    const g = makeGame(makeMockCanvas, "chroma_mage");
    g.spawner.enemies.length = 0;
    const m1 = spawnTarget(g, g.player.x + 38, g.player.y, { hp: 5000 });
    const m2 = spawnTarget(g, g.player.x + 68, g.player.y + 10, { hp: 5000 });
    g.player.aimAngle = 0;
    const ctx = getCombatCtx(g);

    // LMB cycles fire -> ice -> volt
    g.projectiles.length = 0;
    g.player.comboStep = 0;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    g.combat.performPrimaryAttack(ctx);
    const el1 = g.projectiles[g.projectiles.length - 1]?.element;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    g.combat.performPrimaryAttack(ctx);
    const el2 = g.projectiles[g.projectiles.length - 1]?.element;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    g.combat.performPrimaryAttack(ctx);
    const el3 = g.projectiles[g.projectiles.length - 1]?.element;
    assert.deepEqual([el1, el2, el3], ["fire", "ice", "volt"], "Mage LMB cycles Hỏa -> Băng -> Lôi");

    // Passive Cộng Hưởng Sắc Độ: triggering 2-element reaction reduces E CD by 0.5s & grants +10% SPD 1.5s!
    g.projectiles.length = 0;
    m1.element = "fire";
    m1.elementTime = 5.0;
    m1.reactionIcd = 0;
    g.player.skillCd = 3.0;
    g.player.speedBuffTime = 0;
    g.combat.damageEnemy(ctx, m1, 20, false, "hit-ice", "ice");
    assert.ok(g.player.skillCd <= 2.51, `Mage Resonance passive trims 0.5s E CD (now ${g.player.skillCd})`);
    assert.ok(g.player.speedBuffTime >= 1.4 && g.player.speedBuffPct >= 0.1, "Mage Resonance grants +10% SPD for 1.5s");

    // Hold-LMB Tam Nguyên Hội Tụ: fires 3 orbs (fire, ice, wind) & spreads existing aura from m1 to m2!
    g.projectiles.length = 0;
    m1.element = "volt";
    m1.elementTime = 5.0;
    m2.element = null;
    m2.elementTime = 0;
    m2.x = m1.x + 28;
    m2.y = m1.y + 34; // Off-axis so projectiles hit m1 ONLY, testing pure aura spread to m2!
    g.player.stamina = 100;
    g.combat.performChargedAttack(ctx, false);
    assert.deepEqual(
      g.projectiles.map((p) => p.element),
      ["fire", "ice", "wind"],
      "Mage Hold-LMB fires Hỏa -> Băng -> Gió orbs"
    );
    for (let i = 0; i < 15; i++) g.combat.update(ctx, 0.02);
    assert.equal(m2.element, "volt", "Mage Hold-LMB spreads existing elemental aura to nearby unmarked enemy");

    // [E] Tinh Trận Trọng Lực: spawns gravity_well at cursor -> after 0.4s pulls & roots 1.2s!
    g.hazards.length = 0;
    m1.x = g.player.x + 120;
    m1.y = g.player.y;
    m1.rootTime = 0;
    const gx = g.player.x + 85;
    const gy = g.player.y;
    g.player.skillCd = 0;
    const eCtx = getCombatCtx(g, { x: gx, y: gy });
    g.combat.performSkillE(eCtx);
    const gw = g.hazards.find((h) => h.kind === "gravity_well");
    assert.ok(gw, "Mage [E] spawns gravity_well at cursor");
    const distBeforePull = Math.hypot(m1.x - gx, m1.y - gy);
    for (let i = 0; i < 25; i++) g.combat.update(eCtx, 0.02);
    const distAfterPull = Math.hypot(m1.x - gx, m1.y - gy);
    assert.ok(distAfterPull < distBeforePull - 10, "Gravity Well pulls enemies strongly toward center");
    assert.ok(m1.rootTime >= 1.0, "Gravity Well roots pulled non-boss enemies for 1.2s");

    // [Q] Nhật Thực Thất Sắc: 5 sequential element meteors + 6s chroma_sanctuary
    g.hazards.length = 0;
    g.player.overdrive = 100;
    const qCtx = getCombatCtx(g, { x: g.player.x + 70, y: g.player.y });
    g.combat.performUltimateQ(qCtx);
    const meteors = g.hazards.filter((h) => h.kind === "meteor");
    assert.equal(meteors.length, 5, "Mage [Q] spawns 5 Eclipse meteor waves");
    assert.deepEqual(
      meteors.map((m) => m.element),
      ["fire", "ice", "volt", "wind", "prism"],
      "Eclipse meteors drop in 5-element sequence"
    );
    assert.ok(g.hazards.some((h) => h.kind === "chroma_sanctuary" && h.maxLife >= 6.0), "Mage [Q] deploys 6s color sanctuary");
  }

  // =========================================================================
  // 4. Bit Rogue — Passive Ambush (+30% Crit DMG + Void Marks), N3 Execute,
  //    Hold-LMB Boomerang Dual-Hit (35% Slow + 2 Marks), E Shadow Return + -50% Kill Reset,
  //    Q Untargetable 0.5s + 2 Clones (+40% ASPD, +20% Crit)
  // =========================================================================
  {
    const g = makeGame(makeMockCanvas, "bit_rogue");
    g.spawner.enemies.length = 0;
    const e = spawnTarget(g, g.player.x + 26, g.player.y, { hp: 4000 });
    g.player.aimAngle = 0;
    const ctx = getCombatCtx(g);

    // Dash triggers 1.5s ambush window -> first hit applies Void Mark!
    g.player.dashCd = 0;
    g.combat.performDash(ctx, 1, 0);
    assert.ok((g.player.rogueAmbushTimer ?? 0) >= 1.4, "Rogue Dash opens 1.5s Ambush window");
    e.x = g.player.x + 24;
    e.y = g.player.y;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    g.player.comboStep = 0;
    g.combat.performPrimaryAttack(ctx);
    assert.ok((e.voidMarkStacks ?? 0) >= 1, "Rogue Ambush strike applies Dấu Ấn Hư Không [Void]");

    // N3 detonates Void Marks for % missing HP execute!
    e.hp = 1500;
    e.voidMarkStacks = 3;
    e.voidMarkTimer = 5.0;
    g.player.comboStep = 2;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    g.combat.performPrimaryAttack(ctx);
    assert.equal(e.voidMarkStacks, 0, "Rogue N3 detonates all 3 Void Marks");
    assert.ok(e.hp < 1425, `Rogue N3 Void Mark detonation executes missing HP (hp=${e.hp})`);

    // Hold-LMB Phi Tiêu Điểm Ảnh: 5 shurikens return after 0.6s; dual-hit slows 35% & adds 2 Void Marks!
    g.projectiles.length = 0;
    e.x = g.player.x + 56;
    e.y = g.player.y;
    e.hp = 4000;
    e.slowTime = 0;
    e.slowPct = 0;
    e.voidMarkStacks = 0;
    g.player.stamina = 100;
    g.combat.performChargedAttack(ctx, false);
    assert.equal(g.projectiles.length, 5, "Rogue Hold-LMB throws 5 return shurikens");
    assert.ok(g.projectiles.every((p) => p.returnToPlayer && p.isRogueShuriken), "Shurikens configured to return to Rogue");
    for (let i = 0; i < 65; i++) g.combat.update(ctx, 0.02);
    assert.ok(e.slowTime > 0 && (e.slowPct ?? 0) >= 0.34, "Dual-hit shuriken slows target by 35%");
    assert.ok((e.voidMarkStacks ?? 0) >= 2, "Dual-hit shuriken applies 2 Void Marks");

    // [E] Ảnh Kích Đột Nhập: leaves Shadow Anchor & Delayed Death Mark; Recast E2 blinks back; killing marked target cuts E CD 50%!
    const startX = g.player.x;
    const startY = g.player.y;
    e.x = startX + 34;
    e.y = startY;
    g.player.skillCd = 0;
    g.combat.performSkillE(ctx);
    assert.equal(g.player.skillRecastKind, "rogue_shadow_return", "Rogue [E] opens Shadow Return recast");
    assert.ok((e.rogueDeathMarkTime ?? 0) > 0, "Rogue [E] applies Delayed Death Mark");
    // Move forward & wait past lockout -> press [E2] -> blinks back to exact origin!
    g.player.x = startX + 85;
    g.combat.update(ctx, 0.2);
    g.combat.performSkillE(ctx);
    assert.ok(Math.hypot(g.player.x - startX, g.player.y - startY) < 2, "Rogue Recast [E2] blinks back to Shadow Anchor");

    // Killing marked target halves remaining E cooldown!
    e.rogueDeathMarkTime = 2.0;
    g.player.skillCd = 3.6;
    g.combat.damageEnemy(ctx, e, 99999, true);
    assert.ok(g.player.skillCd <= 1.85, `Killing marked target cuts Rogue E CD by 50% (now ${g.player.skillCd})`);

    // [Q] Vũ Điệu Phân Thân: 0.5s untargetable + 6.0s 2 clones (+40% ASPD, +20% Crit)
    g.player.overdrive = 100;
    const baseAspd = g.combat.getPlayerAttackSnapshot(ctx).totalAttackSpeedMultiplier;
    g.combat.performUltimateQ(ctx);
    assert.ok((g.player.untargetableTime ?? 0) >= 0.48, "Rogue [Q] grants 0.5s untargetable state");
    assert.ok(g.player.cloneTime >= 5.9, "Rogue [Q] summons 2 Shadow Clones for 6s");
    const cloneAspd = g.combat.getPlayerAttackSnapshot(ctx).totalAttackSpeedMultiplier;
    assert.ok(Math.abs(cloneAspd / baseAspd - 1.4) < 0.05, "Rogue [Q] boosts ASPD by +40%");
    // Verify untargetable blocks incoming damage!
    const hpPreHit = g.player.hp;
    g.player.invuln = 0;
    g.combat.damagePlayer(ctx, 50, g.player.x + 10, g.player.y);
    assert.equal(g.player.hp, hpPreHit, "Untargetable Rogue takes 0 damage");
  }

  // =========================================================================
  // 5. Pixel Tinker — Passive (Overclock +35%, 15% Heal, Near-Turret +10% SPD),
  //    LMB Volt Bounce, Hold-LMB -20% Weaken + Synced Turret Lasers,
  //    E Turret Deploy + Close Jetpack, Q 7s Drone Heal + 3-Bolt Cluster Turrets
  // =========================================================================
  {
    const g = makeGame(makeMockCanvas, "pixel_tinker");
    g.spawner.enemies.length = 0;
    const t1 = spawnTarget(g, g.player.x + 48, g.player.y, { hp: 5000, shield: 300, atk: 50 });
    const t2 = spawnTarget(g, g.player.x + 88, g.player.y + 18, { hp: 5000 });
    g.player.aimAngle = 0;
    const supportEvents: Array<{ kind: string; amount: number }> = [];
    const ctx = getCombatCtx(g, { x: g.player.x + 22, y: g.player.y });
    ctx.onCoopPartySupport = (ev) => supportEvents.push({ kind: ev.kind, amount: ev.amount });

    // [E] deploys turret & triggers jetpack recoil when enemy is close / cast near self!
    g.turrets.length = 0;
    g.player.skillCd = 0;
    g.combat.performSkillE(ctx);
    assert.equal(g.turrets.length, 1, "Tinker [E] deploys Volt Turret");
    assert.ok(g.player.dashing > 0, "Tinker [E] fires jetpack recoil when cast close / enemy near");
    const tur = g.turrets[0]!;
    tur.hp = Math.round(tur.maxHp * 0.5);
    tur.overclockTime = 0;

    // LMB bolt passing through own turret heals 15% MaxHP & triggers 3s Overclock (+35% fire rate), AND bounces to t2!
    g.projectiles.length = 0;
    const t2HpBefore = t2.hp;
    tur.x = g.player.x + 22;
    tur.y = g.player.y;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    g.combat.performPrimaryAttack(ctx);
    for (let i = 0; i < 20; i++) g.combat.update(ctx, 0.02);
    assert.ok(tur.overclockTime > 2.0, "Tinker LMB hitting own turret activates 3s Overclock");
    assert.ok(tur.hp >= Math.round(tur.maxHp * 0.64), "Tinker Passive heals turret by 15% MaxHP");
    assert.equal(g.player.tinkerTurretHaste, true, "Tinker gains +10% Move Speed near own turret");
    assert.ok(t2.hp < t2HpBefore, "Tinker LMB Volt bolt bounces to nearest neighbor for 50% damage");

    // Hold-LMB Pháo Xung Chấn Điện Từ: applies -20% Weaken & commands turrets to fire synced empowered lasers!
    t1.weakenTime = 0;
    const t1HpPreLaser = t1.hp;
    g.player.stamina = 100;
    g.combat.performChargedAttack(ctx, false);
    assert.ok((t1.weakenTime ?? 0) >= 2.8 && (t1.weakenPct ?? 0) >= 0.2, "Tinker Hold-LMB reduces enemy damage by 20% for 3s");
    assert.ok(t1.hp < t1HpPreLaser, "Tinker Hold-LMB + synced turret lasers damage target");

    // [Q] Giao Thức Siêu Mạch: 7s Drone + 3-bolt cluster turrets + party heal!
    g.player.hp = Math.round(g.player.maxHp * 0.6);
    g.player.overdrive = 100;
    g.combat.performUltimateQ(ctx);
    assert.ok(g.player.droneTime >= 6.9, "Tinker [Q] activates 7s Overload Drone");
    assert.ok((tur.superModeTime ?? 0) >= 6.9, "Tinker [Q] upgrades turrets to Siêu Pháo Đạn Chùm");
    g.projectiles.length = 0;
    tur.fireCd = 0;
    g.combat.update(ctx, 0.05);
    const turretShots = g.projectiles.filter((p) => p.owner === "turret");
    assert.ok(turretShots.length >= 3, `Super Turret fires 3-bolt cluster spread (fired ${turretShots.length})`);
    for (let i = 0; i < 25; i++) g.combat.update(ctx, 0.05);
    assert.ok(supportEvents.some((ev) => ev.kind === "heal"), "Tinker Drone broadcasts Co-op party heal");
  }

  // =========================================================================
  // 6. Chroma Ranger — Passive 3-Hit %MaxHP Wind Proc + 3x15% ASPD,
  //    Hold-LMB 1.0s Scaling Pierce + >=2 Mark Crit Bonus,
  //    E Tumble AA-Reset + Song Tiễn (+2 Marks & Close Knockback),
  //    Q Săn Mồi Sắc Độ (7s, +30% ASPD, -40% E CD, Extra Homing Arrow)
  // =========================================================================
  {
    const g = makeGame(makeMockCanvas, "chroma_ranger");
    g.spawner.enemies.length = 0;
    const rTgt = spawnTarget(g, g.player.x + 44, g.player.y, { hp: 6000 });
    g.player.aimAngle = 0;
    const ctx = getCombatCtx(g);

    // 3 consecutive LMB hits trigger Điểm Yếu Sắc Độ (%MaxHP Wind proc + +15% ASPD)!
    const baseRangerAspd = g.combat.getPlayerAttackSnapshot(ctx).totalAttackSpeedMultiplier;
    for (let s = 0; s < 3; s++) {
      g.projectiles.length = 0;
      g.player.atkCd = 0;
      g.player.nextAttackTime = 0;
      g.combat.performPrimaryAttack(ctx);
      for (let i = 0; i < 15; i++) g.combat.update(ctx, 0.02);
    }
    assert.equal(g.player.rangerPassiveAspdStacks, 1, "3rd consecutive hit procs Điểm Yếu Sắc Độ (+1 ASPD stack)");
    const boostedRangerAspd = g.combat.getPlayerAttackSnapshot(ctx).totalAttackSpeedMultiplier;
    assert.ok(boostedRangerAspd > baseRangerAspd * 1.12, "Ranger passive stack boosts ASPD by +15%");

    // [E] Lộn Gió Bắn Xuyên: resets AA cooldown immediately & empowers next shot into Song Tiễn (2 arrows + close knockback)!
    rTgt.x = g.player.x + 28;
    rTgt.spd = 0;
    const xBeforeKb = rTgt.x;
    g.player.atkCd = 0.25;
    g.player.nextAttackTime = (g.player.combatTime ?? 0) + 0.25;
    g.player.skillCd = 0;
    g.combat.performSkillE(ctx);
    assert.equal(g.player.atkCd, 0, "Ranger [E] immediately resets basic attack CD");
    assert.equal(g.player.rangerTwinShotReady, true, "Ranger [E] empowers next shot into Song Tiễn");
    g.projectiles.length = 0;
    g.combat.performPrimaryAttack(ctx);
    assert.ok(g.projectiles.length >= 2, "Song Tiễn fires 2 consecutive arrows");
    for (let i = 0; i < 15; i++) g.combat.update(ctx, 0.02);
    assert.ok(rTgt.x > xBeforeKb + 10, `Song Tiễn knocks back close enemies (${xBeforeKb} -> ${rTgt.x.toFixed(1)})`);
    assert.equal(rTgt.rangerMarkStacks, 2, "Song Tiễn stacks 2 Điểm Yếu marks on target");

    // Hold-LMB Tiễn Xuyên Phá: 1.0s full draw deals higher dmg than 0.3s draw, pierces line, & boosts Crit vs >=2 stacks!
    const origRand = Math.random;
    Math.random = () => 0.99; // Isolate pure draw-time damage scaling from random crit variance
    try {
      g.projectiles.length = 0;
      g.player.stamina = 100;
      g.player.chargeTime = 0.3;
      g.combat.performChargedAttack(ctx, false);
      const shortChargeDmg = g.projectiles[0]!.damage;
      g.projectiles.length = 0;
      g.player.stamina = 100;
      g.player.chargeTime = 1.0;
      g.combat.performChargedAttack(ctx, false);
      const fullChargeProj = g.projectiles[0]!;
      assert.ok(
        fullChargeProj.damage > shortChargeDmg * 1.3,
        `1.0s full draw Tiễn Xuyên Phá scales damage significantly (${shortChargeDmg} -> ${fullChargeProj.damage})`
      );
      assert.ok(fullChargeProj.pierce >= 8 && fullChargeProj.isRangerPiercingCharge, "Tiễn Xuyên Phá pierces entire enemy line");
    } finally {
      Math.random = origRand;
    }

    // [Q] Săn Mồi Sắc Độ: 7s duration, +30% ASPD, -40% E CD, +1 extra homing arrow on normal attack!
    g.player.overdrive = 100;
    g.player.rangerPassiveAspdStacks = 0;
    g.player.precisionCombo = 0;
    const preHuntAspd = g.combat.getPlayerAttackSnapshot(ctx).totalAttackSpeedMultiplier;
    g.combat.performUltimateQ(ctx);
    assert.ok((g.player.chromaticHuntTime ?? 0) >= 6.9, "Ranger [Q] lasts 7s");
    const huntAspd = g.combat.getPlayerAttackSnapshot(ctx).totalAttackSpeedMultiplier;
    assert.ok(Math.abs(huntAspd / preHuntAspd - 1.3) < 0.05, "Ranger [Q] grants +30% ASPD");
    g.player.skillCd = 0;
    g.combat.performSkillE(ctx);
    assert.ok(g.player.skillCd <= 4.2 * 0.6 + 0.1, `Ranger [Q] reduces [E] CD by 40% (now ${g.player.skillCd.toFixed(2)}s)`);
    g.player.rangerTwinShotReady = false;
    g.projectiles.length = 0;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    g.combat.performPrimaryAttack(ctx);
    assert.ok(
      g.projectiles.length >= 2 && g.projectiles.some((p) => p.homing),
      "Ranger [Q] fires +1 extra homing arrow on every normal attack"
    );
  }

  // Ensure all 5 starter weapons exist & map cleanly
  for (const cls of CLASSES) {
    const g = makeGame(makeMockCanvas, cls.id);
    assert.ok(g.inv.equipment.weapon && ITEMS[g.inv.equipment.weapon.defId], `${cls.id} has valid starter weapon equipped`);
  }
  assert.equal(getClassDef("prism_knight").passive.name, "Phản Chiếu Lăng Kính");

  return "PASS · Suite 55: v4.5.0 MMORPG Power Budget, Per-Level statGrowth & MOBA x MMORPG 5-Class Rework (Passives, Recast E2, Shield Wall, Gravity Well, Shadow Anchor, Super Turrets & Mark Procs)";
}
