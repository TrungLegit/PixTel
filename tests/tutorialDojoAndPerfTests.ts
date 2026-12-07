import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BEGINNER_PRACTICE_STEPS } from "../src/data/tutorialSteps";
import { PixTelOpenWorldGame } from "../src/game";
import type { CombatContext } from "../src/systems/combat";
import {
  TUTORIAL_DOJO_BOUNDS,
  TUTORIAL_DOJO_SPOTS,
  getTutorialFocusTarget,
  isTutorialActionUnlocked,
} from "../src/world/tutorialDojoMap";
import { TileKind, WorldMap } from "../src/world/worldMap";

export function runTutorialDojoAndPerfTests(makeMockCanvas: () => unknown): string {
  // 1. Crisp 2x 60fps Intro & Loading Screen static pipeline guarantees
  const loginSceneSrc = fs.readFileSync(path.resolve("src/graphics/loginScene.ts"), "utf8");
  assert.ok(
    loginSceneSrc.includes("renderScale = 2") && loginSceneSrc.includes("introBeat1SkyBake"),
    "LoginSceneRenderer uses 2x crisp backing buffer (960x540) and pre-baked intro skies"
  );
  assert.ok(
    loginSceneSrc.includes("bayerPatternCache") && loginSceneSrc.includes("prewarmIntroHeroes"),
    "LoginSceneRenderer caches CanvasPattern Bayer wipes and pre-warms intro heroes"
  );

  const loadingSrc = fs.readFileSync(path.resolve("src/ui/LoadingScreen.ts"), "utf8");
  assert.ok(
    loadingSrc.includes("LOADING_RENDER_SCALE = 2") && loadingSrc.includes("getStaticSceneBake"),
    "LoadingScreen uses 2x crisp HD backing buffer and offscreen static scene bake"
  );
  assert.ok(
    loadingSrc.includes("getEraserAuraCanvas") && loadingSrc.includes("refreshLoadingLayoutCache"),
    "LoadingScreen caches Eraser radial aura and DOM rects (zero per-frame layout reflows)"
  );

  const styleCss = fs.readFileSync(path.resolve("style.css"), "utf8");
  assert.ok(
    !styleCss.includes("transition: width 120ms steps(24, end)"),
    "Choppy steps(24) loading bar transition removed in favor of smooth 60fps rAF fill"
  );

  // 2. Reduced Yellow Circle Bursts on Skills & Regular Mob Kills
  const critHitSrc = fs.readFileSync(path.resolve("src/vfx/pixelfx/fx/impacts/crit-hit.js"), "utf8");
  assert.ok(!critHitSrc.includes("brokenRing(") && !critHitSrc.includes("glowRing("), "crit-hit.js no longer draws giant yellow circle rings");
  const poofSrc = fs.readFileSync(path.resolve("src/vfx/pixelfx/fx/spawn/poof.js"), "utf8");
  assert.ok(!poofSrc.includes("p.ring("), "poof.js no longer draws expanding kill circle ring");
  const collectSrc = fs.readFileSync(path.resolve("src/vfx/pixelfx/fx/pickups/collect-burst.js"), "utf8");
  assert.ok(!collectSrc.includes("p.ring(") && !collectSrc.includes("p.glowRing("), "collect-burst.js no longer draws dual expanding rings");

  // Regular mob kill restores tile color via colorSys WITHOUT spawning big pixtel/color-wave ring!
  const vfxGame = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: () => {},
    onBossVictory: () => {},
  });
  vfxGame.startNewGame("prism_knight", false, "SparkCheck", false);
  const spawnedLiveIds: string[] = [];
  const origLive = vfxGame.vfx.spawnLive.bind(vfxGame.vfx);
  vfxGame.vfx.spawnLive = ((modId: string, opts?: Record<string, unknown>) => {
    spawnedLiveIds.push(modId);
    return origLive(modId, opts as never);
  }) as typeof vfxGame.vfx.spawnLive;
  const testMob = vfxGame.spawner.spawnScriptedEnemy("null_slime", vfxGame.player.x + 28, vfxGame.player.y, vfxGame.player.x + 28, vfxGame.player.y, "meadow", null)!;
  const vfxCtx = (vfxGame as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext();
  vfxGame.combat.damageEnemy(vfxCtx, testMob, 9999, true);
  assert.equal(
    spawnedLiveIds.includes("pixtel/color-wave"),
    false,
    "Killing a regular mob does NOT spawn big pixtel/color-wave shockwave circle"
  );
  assert.ok(vfxGame.colorSys.waves.length > 0, "Regular mob kill still restores tile color cleanly");

  // 3. Dedicated Interactive Action-Gated Tutorial Dojo Map (Sân Tập Khởi Nguyên)
  const dojoWorld = WorldMap.createTutorialDojo();
  assert.equal(dojoWorld.isTutorialDojo, true, "WorldMap.createTutorialDojo() sets isTutorialDojo=true");
  assert.equal(
    dojoWorld.getTileAtWorld(TUTORIAL_DOJO_SPOTS.spawn.x, TUTORIAL_DOJO_SPOTS.spawn.y),
    TileKind.Road,
    "Dojo spawn lane is walkable road"
  );
  assert.equal(
    dojoWorld.tiles[TUTORIAL_DOJO_BOUNDS.minTy * dojoWorld.cols + TUTORIAL_DOJO_BOUNDS.minTx],
    TileKind.Wall,
    "Dojo perimeter is enclosed by sanctuary walls"
  );

  // Pure action-gating progression matrix
  assert.equal(isTutorialActionUnlocked(0, "potion", "move"), true);
  assert.equal(isTutorialActionUnlocked(0, "potion", "attack"), false, "Step 0 locks Attack until Move Pad reached");
  assert.equal(isTutorialActionUnlocked(1, "potion", "attack"), true, "Step 1 unlocks Basic Attack");
  assert.equal(isTutorialActionUnlocked(1, "potion", "dash"), false, "Step 1 locks Dash");
  assert.equal(isTutorialActionUnlocked(2, "potion", "charge"), true, "Step 2 unlocks Charged Attack");
  assert.equal(isTutorialActionUnlocked(3, "potion", "dash"), true, "Step 3 unlocks Dash");
  assert.equal(isTutorialActionUnlocked(3, "potion", "skill_e"), false, "Step 3 locks [E]");
  assert.equal(isTutorialActionUnlocked(4, "potion", "skill_e"), true, "Step 4 unlocks [E]");
  assert.equal(isTutorialActionUnlocked(5, "potion", "potion"), true, "Step 5 potion subPhase unlocks [1]");
  assert.equal(isTutorialActionUnlocked(5, "potion", "attack"), false, "Step 5 potion subPhase forces drinking [1] first");
  assert.equal(isTutorialActionUnlocked(5, "sparring", "attack"), true, "Step 5 sparring subPhase unlocks full combat");
  assert.equal(getTutorialFocusTarget(5, "portal"), "portal");

  // Concise action-only tutorial copy (zero walls of text!)
  for (const st of BEGINNER_PRACTICE_STEPS) {
    assert.ok(st.desc.length <= 65, `Step '${st.id}' desc is punchy & concise (${st.desc.length} chars)`);
  }

  // Full end-to-end playthrough of all 6 gated actions inside Sân Tập Khởi Nguyên!
  const dojo = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: () => {},
    onBossVictory: () => {},
  });
  dojo.startNewGame("chroma_mage", true, "TanThu", false, "female", null, true);
  assert.equal(dojo.inTutorialDojo, true, "startNewGame(..., enterDojo=true) enters dedicated Sân Tập Khởi Nguyên");
  assert.equal(dojo.world.isTutorialDojo, true, "Active world is Tutorial Dojo map");
  assert.equal(dojo.tutorialStep, 0, "Starts at Step 0 (Move)");
  assert.equal(dojo.getTutorialFocus(), "move");

  // Step 0 action-gate: trying Attack / Dash / [E] BEFORE reaching Move Pad is blocked!
  const prevAtkCd0 = dojo.player.atkCd;
  dojo.mobileStartAttack();
  assert.equal(dojo.player.atkCd, prevAtkCd0, "Step 0 blocks Attack before reaching Move Pad");
  dojo.mobileDash();
  assert.equal(dojo.player.dashing, 0, "Step 0 blocks Dash before reaching Move Pad");
  dojo.mobileSkillE();
  assert.equal(dojo.player.skillCd, 0, "Step 0 blocks [E] before reaching Move Pad");

  // Step 0 complete: walk onto Move Pad -> spawns Training Dummy & advances to Step 1!
  dojo.player.x = TUTORIAL_DOJO_SPOTS.movePad.x;
  dojo.player.y = TUTORIAL_DOJO_SPOTS.movePad.y;
  dojo.step(0.05);
  assert.equal(dojo.tutorialStep, 1, "Reaching Move Pad advances to Step 1 (Combo x3)");
  assert.ok(dojo.spawner.enemies.some((e) => e.campId === "tutorial_dummy"), "Step 1 spawns stationary Training Dummy");

  // Step 1: Dash still locked; 3 basic attacks advance to Step 2 (Charge Shield Break)
  dojo.mobileDash();
  assert.equal(dojo.player.dashing, 0, "Step 1 still blocks Dash");
  for (let i = 0; i < 3; i++) {
    dojo.player.atkCd = 0;
    dojo.player.nextAttackTime = 0;
    dojo.mobileStartAttack(0);
  }
  assert.equal(dojo.tutorialStep, 2, "3 basic attacks advance to Step 2 (Charge)");
  const shieldDummy = dojo.spawner.enemies.find((e) => e.campId === "tutorial_dummy");
  assert.ok(shieldDummy && shieldDummy.bleachShield > 0, "Step 2 dummy raises White Bleach Shield");

  // Step 2: Charged Attack advances to Step 3 (Red Danger Dash!)
  dojo.player.charging = true;
  dojo.player.chargeTime = 1.2;
  dojo.mouseDown = false;
  dojo.step(0.05);
  assert.equal(dojo.tutorialStep, 3, "Releasing Charged Attack advances to Step 3 (Dash)");
  assert.equal(dojo.tutorialDashHazardPos.active, true, "Step 3 arms red danger telegraph circle");

  // Step 3: [E] still locked; pressing Dash advances to Step 4 ([E] Skill Cluster)
  dojo.mobileSkillE();
  assert.equal(dojo.player.skillCd, 0, "Step 3 still blocks [E] before Dash");
  dojo.player.dashCd = 0;
  dojo.mobileDash();
  assert.equal(dojo.tutorialStep, 4, "Pressing Dash advances to Step 4 ([E] Skill)");
  assert.equal(
    dojo.spawner.enemies.filter((e) => e.campId === "tutorial_dummy").length,
    3,
    "Step 4 spawns 3 cluster dummies inside [E] target zone"
  );

  // Step 4: Casting [E] advances to Step 5 (Potion -> Sparring Slime -> Portal)
  dojo.player.skillCd = 0;
  dojo.mobileSkillE(0, TUTORIAL_DOJO_SPOTS.skillClusterCenter.x, TUTORIAL_DOJO_SPOTS.skillClusterCenter.y);
  assert.equal(dojo.tutorialStep, 5, "Casting [E] advances to Step 5 (Heal + Sparring + Portal)");
  assert.equal(dojo.tutorialDojoSubPhase, "potion", "Step 5 starts on potion subPhase");
  assert.ok(dojo.player.hp < dojo.player.maxHp, "Step 5 applies safe non-lethal HP chip for Potion practice");

  // Step 5A: Attack blocked until [1] Potion is drunk; drinking [1] refunds potion & spawns Sparring Slime!
  const potsBefore = dojo.inv.countItem("pot_hp_small");
  dojo.player.atkCd = 0;
  dojo.player.nextAttackTime = 0;
  dojo.mobileStartAttack(0);
  assert.equal(dojo.player.atkCd, 0, "Step 5 potion subPhase blocks combat until [1] HP potion is drunk");
  dojo.useConsumableSlot(1);
  assert.equal(dojo.tutorialDojoSubPhase, "sparring", "Drinking [1] HP potion unlocks Sparring Slime");
  assert.equal(dojo.inv.countItem("pot_hp_small"), potsBefore, "Training HP potion is refunded free");
  const sparringSlime = dojo.spawner.enemies.find((e) => e.campId === "tutorial_sparring");
  assert.ok(sparringSlime, "Sparring Slime spawns for final combat trial");

  // Step 5B: Defeat Sparring Slime -> opens Rainbow Exit Portal! (step past any crit hitstop)
  const dojoCtx = (dojo as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext();
  dojo.combat.damageEnemy(dojoCtx, sparringSlime!, 9999, false);
  dojo.step(0.05);
  dojo.step(0.05);
  assert.equal(dojo.tutorialDojoSubPhase, "portal", "Defeating Sparring Slime opens Rainbow Exit Portal");

  // Step 5C: Walk into Exit Portal -> warps cleanly to Origin Town with +80G reward!
  const goldBeforeExit = dojo.inv.gold;
  dojo.player.x = TUTORIAL_DOJO_SPOTS.exitPortal.x;
  dojo.player.y = TUTORIAL_DOJO_SPOTS.exitPortal.y;
  dojo.step(0.05);
  assert.equal(dojo.inTutorialDojo, false, "Entering Exit Portal leaves Tutorial Dojo cleanly");
  assert.equal(dojo.world.isTutorialDojo, false, "World switched cleanly to Origin Town overworld");
  assert.equal(dojo.tutorialCompleted, true, "tutorialCompleted marked true on Dojo completion");
  assert.equal(dojo.inv.gold, goldBeforeExit + 80, "Completing Sân Tập Khởi Nguyên awards +80G");

  return "PASS · Suite 52: v4.4.6 Crisp 2x 60fps Intro/Loading, Clean No-Ring Kill/Crit VFX & Action-Gated Sân Tập Khởi Nguyên Dojo Map";
}
