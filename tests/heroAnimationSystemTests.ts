import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { ClassId } from "../src/data/types";
import { CLASSES } from "../src/data/classes";
import { STARTER_WEAPON_BY_CLASS } from "../src/data/equipments";
import {
  ANIM_TIMING_TABLE,
  drawPixelfxHero,
  getClassShowcaseEquipment,
  getOrBakePixelfxHero,
  type BakedPixelfxHero,
  type PixelfxHeroAnimState,
} from "../src/graphics/pixelfxHeroModels";
import { getWeaponAnchorOffset, type HeroAnimState } from "../src/graphics/paperDoll";
import { PixTelOpenWorldGame } from "../src/game";
import type { CombatContext } from "../src/systems/combat";
import type { EnemyEntity } from "../src/world/entities";

function countOpaquePixels(baked: BakedPixelfxHero): number {
  let count = 0;
  for (let i = 0; i < baked.actor.mask.data.length; i++) {
    if (baked.actor.mask.data[i]) count++;
  }
  return count;
}

function diffMaskPixels(a: BakedPixelfxHero, b: BakedPixelfxHero): number {
  const len = Math.min(a.actor.mask.data.length, b.actor.mask.data.length);
  let diffs = 0;
  for (let i = 0; i < len; i++) {
    if (a.actor.mask.data[i] !== b.actor.mask.data[i] || a.actor.pixels[i] !== b.actor.pixels[i]) {
      diffs++;
    }
  }
  return diffs;
}

function makeDummyEnemy(uid: number, x: number, y: number, shield = 0): EnemyEntity {
  return {
    uid,
    defId: "moss_slime",
    x,
    y,
    vx: 0,
    vy: 0,
    hp: 300,
    maxHp: 300,
    bleachShield: shield,
    maxBleachShield: shield,
    radius: 10,
    facing: -1,
    facingDir: "left",
    state: "aggro",
    aiTimer: 1,
    atkCd: 1,
    hitFlash: 0,
    stunTime: 0,
    vulnTime: 0,
    slowTime: 0,
    burnTime: 0,
    burnDmg: 0,
    poisonTime: 0,
    poisonDmg: 0,
    element: null,
    elementTime: 0,
    reactionIcd: 0,
    homeX: x,
    homeY: y,
    walkTime: 0,
    isBoss: false,
    isElite: false,
    isWorldBoss: false,
    telegraphTime: 0,
    telegraphMax: 0,
    telegraphType: "circle",
    telegraphX: x,
    telegraphY: y,
    telegraphRadius: 20,
    telegraphAngle: 0,
    phase: 1,
    alertTimer: 0,
    animKind: "idle",
    animTime: 0,
    animDuration: 0.4,
    level: 1,
    expReward: 10,
    goldReward: 5,
  };
}

export function runHeroAnimationSystemTests(makeMockCanvas: () => HTMLCanvasElement): string {
  // 1. 60fps ANIM_TIMING_TABLE verification
  assert.deepEqual(ANIM_TIMING_TABLE.combo_n1_n2.anticipationFrames, [2, 3], "N1/N2 anticipation 2-3f");
  assert.deepEqual(ANIM_TIMING_TABLE.combo_n1_n2.activeFrames, [3, 4], "N1/N2 active 3-4f");
  assert.deepEqual(ANIM_TIMING_TABLE.combo_n1_n2.hitstopMs, [0, 0], "N1/N2 keeps 0ms hitstop for fluid cadence");
  assert.deepEqual(ANIM_TIMING_TABLE.combo_n3.anticipationFrames, [4, 5], "N3 anticipation 4-5f");
  assert.deepEqual(ANIM_TIMING_TABLE.combo_n3.hitstopMs, [35, 45], "N3 finisher hitstop 35-45ms");
  assert.deepEqual(ANIM_TIMING_TABLE.skill_e.activeFrames, [5, 8], "Skill E active 5-8f");
  assert.deepEqual(ANIM_TIMING_TABLE.ult_q.anticipationFrames, [8, 12], "Ult Q anticipation 8-12f");
  assert.deepEqual(ANIM_TIMING_TABLE.ult_q.hitstopMs, [60, 75], "Ult Q hitstop 60-75ms");

  // 2. All 7 HeroAnimState values & weapon anchor offsets
  const all7States: HeroAnimState[] = ["idle", "run", "attack", "charge", "dash", "skill_e", "ult_q"];
  for (const st of all7States) {
    const off = getWeaponAnchorOffset(1, "right", st);
    assert.ok(Number.isFinite(off.dx) && Number.isFinite(off.dy), `Weapon anchor offset valid for ${st}`);
  }
  assert.ok(
    getWeaponAnchorOffset(1, "right", "ult_q").dy < getWeaponAnchorOffset(1, "right", "attack").dy,
    "Ult Q weapon anchor elevates cleanly above standard attack height"
  );

  // 3. Bake & verify distinct frames for ALL 5 classes across 7 states, Sprint, N1/N2/N3, Charge tiers, E/E2, Ult Q, and Strafe & Kite!
  const mockCanvas = makeMockCanvas();
  const mockCtx = mockCanvas.getContext("2d")!;

  for (const cls of CLASSES) {
    const cid: ClassId = cls.id;
    const equip = getClassShowcaseEquipment(cid);

    for (const st of all7States as PixelfxHeroAnimState[]) {
      const baked = getOrBakePixelfxHero(cid, equip, st, 1, 1, "right", 0.62, {
        attackProgress: 0.35,
        comboStep: 1,
        chargePct: 0.9,
      });
      assert.ok(countOpaquePixels(baked) > 40, `${cid} renders non-empty hero pixels for state ${st}`);
    }

    // Distinct run vs sprint (sprinting adds lean & stance shift!)
    const runFrame = getOrBakePixelfxHero(cid, equip, "run", 0, 1, "right", 0.62, { sprinting: false });
    const sprintFrame = getOrBakePixelfxHero(cid, equip, "run", 0, 1, "right", 0.62, { sprinting: true });
    assert.ok(diffMaskPixels(runFrame, sprintFrame) > 8, `${cid} sprint pose differs visibly from normal run`);

    // Distinct N1 / N2 / N3 combo frames
    const n1Kind =
      cid === "prism_knight"
        ? "slash_1"
        : cid === "chroma_mage"
          ? "cast_1"
          : cid === "bit_rogue"
            ? "flurry_1"
            : cid === "pixel_tinker"
              ? "shoot"
              : "bow_quick_shot";
    const n2Kind =
      cid === "prism_knight"
        ? "slash_2"
        : cid === "chroma_mage"
          ? "cast_2"
          : cid === "bit_rogue"
            ? "flurry_2"
            : cid === "pixel_tinker"
              ? "shoot"
              : "bow_quick_shot";
    const n3Kind =
      cid === "prism_knight"
        ? "cleave"
        : cid === "chroma_mage"
          ? "cast_3"
          : cid === "bit_rogue"
            ? "spin"
            : cid === "pixel_tinker"
              ? "shoot_heavy"
              : "bow_quick_shot";
    const fN1 = getOrBakePixelfxHero(cid, equip, "attack", 0, 1, "right", 0.62, {
      attackKind: n1Kind,
      attackProgress: 0.35,
      comboStep: 1,
    });
    const fN2 = getOrBakePixelfxHero(cid, equip, "attack", 0, 1, "right", 0.62, {
      attackKind: n2Kind,
      attackProgress: 0.35,
      comboStep: 2,
    });
    const fN3 = getOrBakePixelfxHero(cid, equip, "attack", 0, 1, "right", 0.62, {
      attackKind: n3Kind,
      attackProgress: 0.35,
      comboStep: 3,
    });
    assert.ok(diffMaskPixels(fN1, fN2) > 4, `${cid} N1 vs N2 produces distinct attack poses`);
    assert.ok(diffMaskPixels(fN2, fN3) > 8, `${cid} N2 vs N3 produces distinct finisher pose`);

    // Distinct 3-tier Charge poses (tier 0 vs tier 2)
    const chgLow = getOrBakePixelfxHero(cid, equip, "charge", 0, 1, "right", 0.62, { chargePct: 0.2 });
    const chgPeak = getOrBakePixelfxHero(cid, equip, "charge", 0, 1, "right", 0.62, { chargePct: 0.95 });
    assert.ok(diffMaskPixels(chgLow, chgPeak) > 4, `${cid} charge tier 0 vs peak tier 2 differs visibly`);

    // Distinct Ult Q vs Idle
    const idleF = getOrBakePixelfxHero(cid, equip, "idle", 0, 1, "right", 0.62);
    const ultF = getOrBakePixelfxHero(cid, equip, "ult_q", 0, 1, "right", 0.62, { attackProgress: 0.45 });
    assert.ok(diffMaskPixels(idleF, ultF) > 15, `${cid} ult_q pose differs visibly from idle`);

    // Exercise drawPixelfxHero overlays (Smear Arc, Charge aura, Skill E, Ult Q, Sprint, TurnFlash, Hunt)
    for (const testOpts of [
      { animState: "attack" as const, attackKind: n3Kind, attackProgress: 0.35, comboStep: 3 as const, attackElement: "volt" as const },
      { animState: "charge" as const, chargePct: 0.92 },
      { animState: "skill_e" as const, attackProgress: 0.4, skillRecast: false },
      { animState: "skill_e" as const, attackProgress: 0.4, skillRecast: true },
      { animState: "ult_q" as const, attackProgress: 0.45, huntActive: cid === "chroma_ranger" },
      { animState: "run" as const, sprinting: true, turnFlash: cid === "bit_rogue" },
    ]) {
      drawPixelfxHero(mockCtx, {
        classId: cid,
        equipment: equip,
        x: 64,
        y: 64,
        walkFrame: 1,
        facing: 1,
        aimAngle: 0,
        time: 1.25,
        ...testOpts,
      });
    }
  }

  // 4. Upper/Lower Body Split (Strafe & Kite) verification for ranged kiting classes
  for (const kiteClass of ["chroma_ranger", "chroma_mage", "pixel_tinker"] as ClassId[]) {
    const eq = getClassShowcaseEquipment(kiteClass);
    const kind = kiteClass === "chroma_ranger" ? "bow_quick_shot" : kiteClass === "chroma_mage" ? "cast_1" : "shoot";
    const stillAtk = getOrBakePixelfxHero(kiteClass, eq, "attack", 0, 1, "right", 0.62, {
      attackKind: kind,
      attackProgress: 0.35,
      strafeDir: 0,
    });
    const fwdStrafe = getOrBakePixelfxHero(kiteClass, eq, "attack", 0, 1, "right", 0.62, {
      attackKind: kind,
      attackProgress: 0.35,
      strafeDir: 1,
    });
    const backKite = getOrBakePixelfxHero(kiteClass, eq, "attack", 0, 1, "right", 0.62, {
      attackKind: kind,
      attackProgress: 0.35,
      strafeDir: -1,
    });
    assert.ok(
      diffMaskPixels(stillAtk, fwdStrafe) > 4,
      `${kiteClass} forward strafe splits animated legs from stationary attack pose`
    );
    assert.ok(
      diffMaskPixels(fwdStrafe, backKite) > 4,
      `${kiteClass} backpedal kiting reverses lower-body stride from forward strafe`
    );
  }

  // 5. Knight & Rogue E1 vs E2 Recast distinct poses
  for (const e2Class of ["prism_knight", "bit_rogue"] as ClassId[]) {
    const eq = getClassShowcaseEquipment(e2Class);
    const e1 = getOrBakePixelfxHero(e2Class, eq, "skill_e", 0, 1, "right", 0.62, { attackProgress: 0.38, skillRecast: false });
    const e2 = getOrBakePixelfxHero(e2Class, eq, "skill_e", 0, 1, "right", 0.62, { attackProgress: 0.38, skillRecast: true });
    assert.ok(diffMaskPixels(e1, e2) > 12, `${e2Class} E2 recast renders distinct choreography from E1`);
  }

  // 6. Combat choreography, E2 Recasts, Hitstop & Class Mechanics integration
  const makeGame = (cid: ClassId) => {
    const g = new PixTelOpenWorldGame(makeMockCanvas(), {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    g.startNewGame(cid, false, "AnimHero", false);
    g.player.x = 320;
    g.player.y = 320;
    g.player.aimAngle = 0;
    g.spawner.enemies.length = 0;
    const wId = STARTER_WEAPON_BY_CLASS[cid];
    if (!g.inv.equipment.weapon || g.inv.equipment.weapon.defId !== wId) {
      g.inv.equipment.weapon = { uid: `anim_w_${cid}`, defId: wId, enhanceLevel: 0, qty: 1 };
    }
    return g;
  };

  const makeTrackedCtx = (g: PixTelOpenWorldGame) => {
    const hitstops: number[] = [];
    const baseCtx = (g as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext();
    const ctx: CombatContext = {
      ...baseCtx,
      safeZone: false,
      addHitstop: (sec: number) => {
        hitstops.push(sec);
        baseCtx.addHitstop(sec);
      },
    };
    return { ctx, hitstops };
  };

  // 6a. Prism Knight: N3 Quake + 45ms hitstop, E1 -> E2 Prism Beam, Ult Q -> ult_q + 68ms hitstop + dual shake echo
  {
    const g = makeGame("prism_knight");
    const { ctx, hitstops } = makeTrackedCtx(g);
    g.spawner.enemies.push(makeDummyEnemy(9001, g.player.x + 26, g.player.y, 10));
    g.player.comboStep = 2; // N3
    g.player.atkCd = 0;
    g.combat.performPrimaryAttack(ctx);
    assert.equal(g.player.activeComboStep, 3, "Prism Knight N3 stamps activeComboStep=3");
    assert.equal(g.player.attackAnimElement, "quake", "Prism Knight N3 applies Quake cone element");
    assert.ok(hitstops.some((h) => h >= 0.044 && h <= 0.046), "Prism Knight N3 finisher hit triggers 45ms hitstop");
    assert.ok(hitstops.some((h) => h >= 0.065 && h <= 0.072), "Guard Break triggers 68ms hitstop");

    // E1 -> E2 Shield-Snap Prism Beam (unified with v4.5.0 skillRecastKind)
    g.player.skillCd = 0;
    g.combat.performSkillE(ctx);
    assert.equal(g.player.attackAnimState, "skill_e", "Prism Knight E1 sets skill_e animState");
    assert.equal(g.player.skillRecastKind, "knight_prism_beam", "Prism Knight E1 opens knight_prism_beam E2 window");
    assert.ok((g.player.skillRecastTimer ?? 0) >= 1.9, "Prism Knight E2 window stays open ~2.0s");
    assert.ok(g.player.skillCd > 0, "E1 puts skill on cooldown while allowing E2 recast");

    g.player.skillRecastLockout = 0;
    g.combat.performSkillE(ctx);
    assert.equal(g.player.attackAnimState, "skill_e", "Prism Knight E2 keeps skill_e animState");
    assert.equal(g.player.skillRecastAnim, true, "Prism Knight E2 sets skillRecastAnim=true");
    assert.ok(!g.player.skillRecastKind, "Prism Knight E2 consumes recast window");

    // Ult Q
    hitstops.length = 0;
    g.player.overdrive = 100;
    g.combat.performUltimateQ(ctx);
    assert.equal(g.player.attackAnimState, "ult_q", "Prism Knight Q sets ult_q animState");
    assert.ok((g.player.ultFlashTime ?? 0) > 0, "Prism Knight Q triggers subtle backdrop flash");
    assert.ok((g.player.ultShakeEchoTime ?? 0) > 0, "Prism Knight Q schedules 2nd screen shake pulse");
    assert.ok(hitstops.some((h) => h >= 0.065 && h <= 0.072), "Prism Knight Q triggers 68ms hitstop");
  }

  // 6b. Chroma Mage: Deterministic N1 Fire -> N2 Ice -> N3 Volt cycle + Ult Q
  {
    const g = makeGame("chroma_mage");
    const { ctx } = makeTrackedCtx(g);
    const firedElems: string[] = [];
    for (let i = 0; i < 3; i++) {
      g.projectiles.length = 0;
      g.player.atkCd = 0;
      g.combat.performPrimaryAttack(ctx);
      assert.equal(g.player.activeComboStep, i + 1, `Chroma Mage N${i + 1} stamps activeComboStep`);
      firedElems.push(String(g.projectiles[0]?.element ?? ""));
    }
    assert.deepEqual(firedElems, ["fire", "ice", "volt"], "Chroma Mage combo cycles N1 Fire -> N2 Ice -> N3 Volt");
  }

  // 6c. Bit Rogue: E1 Shadow Step -> E2 Shadow Return Blink!
  {
    const g = makeGame("bit_rogue");
    const { ctx } = makeTrackedCtx(g);
    const startX = g.player.x;
    g.player.skillCd = 0;
    g.combat.performSkillE(ctx);
    assert.equal(g.player.attackAnimState, "skill_e", "Bit Rogue E1 sets skill_e animState");
    assert.equal(g.player.skillRecastKind, "rogue_shadow_return", "Bit Rogue E1 opens rogue_shadow_return E2 window");
    assert.ok(Math.abs((g.player.skillRecastAnchorX ?? 0) - startX) < 1, "Bit Rogue E1 leaves Shadow Anchor at origin");

    g.player.x = startX + 64;
    g.player.skillRecastLockout = 0;
    g.combat.performSkillE(ctx);
    assert.equal(g.player.skillRecastAnim, true, "Bit Rogue E2 sets skillRecastAnim=true");
    assert.ok(Math.abs(g.player.x - startX) < 1, "Bit Rogue E2 blinks back to Shadow Anchor");
    assert.ok(!g.player.skillRecastKind, "Bit Rogue E2 consumes swap window");
  }

  // 6d. Pixel Tinker: N3 bigger Volt bolt + Enemy-Proximity Jet-Thruster Escape on E
  {
    const g = makeGame("pixel_tinker");
    const { ctx } = makeTrackedCtx(g);
    g.player.comboStep = 2;
    g.player.atkCd = 0;
    g.projectiles.length = 0;
    g.combat.performPrimaryAttack(ctx);
    assert.equal(g.player.activeComboStep, 3, "Pixel Tinker N3 stamps activeComboStep=3");
    assert.equal(g.projectiles[0]?.element, "volt", "Pixel Tinker N3 fires Volt bolt");
    assert.equal(g.projectiles[0]?.radius, 7, "Pixel Tinker N3 fires enlarged electric bolt (radius 7)");

    // Enemy crowding right next to Tinker triggers Jet-Thruster slide away on [E]
    g.spawner.enemies.push(makeDummyEnemy(9002, g.player.x + 28, g.player.y));
    g.player.skillCd = 0;
    g.player.dashing = 0;
    g.player.dashVx = 0;
    g.combat.performSkillE(ctx);
    assert.equal(g.player.attackAnimState, "skill_e", "Pixel Tinker E sets skill_e animState");
    assert.ok(g.player.dashing > 0 && g.player.dashVx < -100, "Pixel Tinker E slides away with Jet-Thruster when enemy is close");
  }

  // 6e. Chroma Ranger: E Tumble fires 2 parallel arrows + Ult Q sets 1.3x Hunt state
  {
    const g = makeGame("chroma_ranger");
    const { ctx } = makeTrackedCtx(g);
    g.projectiles.length = 0;
    g.player.skillCd = 0;
    g.combat.performSkillE(ctx);
    assert.equal(g.player.attackAnimState, "skill_e", "Chroma Ranger E sets skill_e animState");
    assert.equal(g.projectiles.length, 2, "Chroma Ranger E tumble fires 2 parallel arrows");
    assert.ok(
      Math.abs(g.projectiles[0]!.y - g.projectiles[1]!.y) >= 6,
      "Chroma Ranger E arrows fire side-by-side in parallel"
    );

    g.player.overdrive = 100;
    g.combat.performUltimateQ(ctx);
    assert.equal(g.player.attackAnimState, "ult_q", "Chroma Ranger Q sets ult_q animState");
    assert.ok((g.player.chromaticHuntTime ?? 0) >= 6.9, "Chroma Ranger Q activates 7s Chromatic Hunt");
  }

  // 7. Server VALID_ANIM_STATES accepts all 7 animation states
  const serverSrc = fs.readFileSync(path.resolve("server/coopServer.ts"), "utf8");
  assert.ok(
    serverSrc.includes('"skill_e"') && serverSrc.includes('"ult_q"'),
    "server/coopServer.ts VALID_ANIM_STATES accepts skill_e and ult_q"
  );

  return "PASS · Suite 56: v4.5.1 7-State Hero Animation Overhaul, Strafe & Kite Upper/Lower Split, 5-Class Choreography, E2 Recasts, Smear Arcs & 60fps Hitstop";
}
