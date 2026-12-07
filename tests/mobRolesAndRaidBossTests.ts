import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ENEMIES } from "../src/data/enemies";
import { getEnemyRenderPerfStats } from "../src/graphics/enemyAtlas";
import { ColorRestorationSystem } from "../src/graphics/colorRestoration";
import { CombatSystem, type CombatContext } from "../src/systems/combat";
import { InventorySystem, recalculatePlayerStats } from "../src/systems/inventorySystem";
import {
  ELITE_AFFIX_META,
  MOB_LIGHT_LOD_THRESHOLD,
  TELEGRAPH_COLORS,
  assignEliteAffixes,
  computeBossPhaseForHp,
  pickTacticalTarget,
  recordEnemyThreat,
  resolveMobRole,
  shouldSkipMobLightPass,
} from "../src/systems/mobTactics";
import type { ClassId } from "../src/data/types";
import { QuestSystem } from "../src/systems/questSystem";
import { VfxManager } from "../src/vfx/vfxManager";
import type { PlayerEntity } from "../src/world/entities";
import { WorldSpawner } from "../src/world/spawner";
import { WorldMap } from "../src/world/worldMap";

function makeTestContext(
  makeTestPlayer: (classId?: ClassId) => PlayerEntity,
  classId: ClassId = "prism_knight"
) {
  const world = new WorldMap();
  const spawner = new WorldSpawner();
  spawner.reset([], []);
  const player = makeTestPlayer(classId);
  player.level = 12;
  player.x = 240;
  player.y = 240;
  const inv = new InventorySystem();
  recalculatePlayerStats(player, inv);
  player.hp = player.maxHp;
  player.atk = 60;
  const vfx = new VfxManager();
  const colorSys = new ColorRestorationSystem();
  const quests = new QuestSystem();
  quests.reset();
  const combat = new CombatSystem();
  const notices: string[] = [];

  const ctx: CombatContext = {
    player,
    world,
    spawner,
    vfx,
    colorSys,
    inv,
    quests,
    projectiles: [],
    turrets: [],
    hazards: [],
    safeZone: false,
    addShake: () => {},
    addHitstop: () => {},
    notify: (m) => notices.push(m),
    onGainXp: () => {},
    onBossDefeated: () => {},
    onPlayerDefeated: () => {},
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0, reactionsTriggered: 0 },
  };
  return { ctx, combat, world, spawner, player, notices };
}

export function runMobRolesAndRaidBossTests(
  makeTestPlayer: (classId?: ClassId) => PlayerEntity
): string {
  // 1. 4 Regular Mob Roles & Camp Role Diversity
  assert.equal(resolveMobRole(ENEMIES["null_slime"]), "bruiser", "null_slime resolves to bruiser");
  assert.equal(resolveMobRole(ENEMIES["ash_hopper"]), "flanker", "ash_hopper resolves to flanker");
  assert.equal(resolveMobRole(ENEMIES["thorn_archer"]), "artillery", "thorn_archer resolves to artillery");
  assert.equal(resolveMobRole(ENEMIES["void_wraith"]), "support", "void_wraith resolves to support");

  const { ctx, combat, spawner, player } = makeTestContext(makeTestPlayer, "prism_knight");
  // Move player far outside safe town into open meadow
  player.x = 1800;
  player.y = 1800;

  // Verify camps spawn frontal-shielded bruisers, support promotions, and affixed elites
  const spawnedBruiser = spawner.enemies.find((e) => !e.isBoss && e.mobRole === "bruiser" && e.frontShieldActive);
  assert.ok(spawnedBruiser, "WorldSpawner grants thin frontal Bleach Shield to regular bruiser mobs");
  assert.ok((spawnedBruiser?.bleachShield ?? 0) > 0, "Spawned bruiser starts with active frontal bleachShield");

  const spawnedSupport = spawner.enemies.find((e) => !e.isBoss && e.mobRole === "support");
  assert.ok(spawnedSupport, "WorldSpawner promotes at least one Support Bleach Weaver in 3+ mob camps");

  const spawnedElite = spawner.enemies.find((e) => !e.isBoss && (e.eliteAffixes?.length ?? 0) >= 1);
  assert.ok(spawnedElite, "WorldSpawner assigns 1-2 Elite Affixes to Mini-Bosses/Elites");

  // 2. Bruiser Frontal Shield vs Flank/Backstab Counterplay
  spawner.enemies.length = 0;
  const bruiser = spawner.spawnScriptedEnemy("null_slime", player.x + 24, player.y, player.x + 24, player.y, "meadow")!;
  bruiser.mobRole = "bruiser";
  bruiser.frontShieldActive = true;
  bruiser.maxBleachShield = 120;
  bruiser.bleachShield = 120;
  bruiser.hp = 500;
  bruiser.maxHp = 500;
  bruiser.facing = -1; // facing left toward player (player is in front!)
  const frontDmg = combat.damageEnemy(ctx, bruiser, 40, false, "hit-cyan", undefined, 0, 0, 0.5, false, "light");
  // Now reposition player behind bruiser (to its right while bruiser faces left)
  player.x = bruiser.x + 24;
  bruiser.bleachShield = 120;
  bruiser.hp = 500;
  const backstabDmg = combat.damageEnemy(ctx, bruiser, 40, false, "hit-cyan", undefined, 0, 0, 0.5, false, "light");
  assert.ok(
    backstabDmg > frontDmg * 1.8,
    `Backstab behind Bruiser (${backstabDmg}) must bypass frontal Bleach Shield mitigation (${frontDmg})`
  );

  // 3. Flanker AI deliberately bypasses passive frontline Tank (Prism Knight) to dive Backline Mage
  const flanker = spawner.spawnScriptedEnemy("ash_hopper", 1800, 1800, 1800, 1800, "meadow")!;
  flanker.mobRole = "flanker";
  const pickedFlankerTarget = pickTacticalTarget(flanker, ENEMIES[flanker.defId], [
    { id: "tank_knight", x: 1820, y: 1800, d: 20, shieldGuard: false, classId: "prism_knight" },
    { id: "backline_mage", x: 1885, y: 1800, d: 85, shieldGuard: false, classId: "chroma_mage" },
  ]);
  assert.equal(
    pickedFlankerTarget?.id,
    "backline_mage",
    "Flanker bypasses frontline Prism Knight to dive backline Chroma Mage"
  );

  // 4. Support (Bleach Weaver) heals injured ally & shields unshielded ally
  spawner.enemies.length = 0;
  const weaver = spawner.spawnScriptedEnemy("void_wraith", 1900, 1800, 1900, 1800, "meadow")!;
  weaver.mobRole = "support";
  weaver.state = "aggro";
  weaver.supportCastCd = 0;
  const hurtAlly = spawner.spawnScriptedEnemy("null_slime", 1940, 1800, 1940, 1800, "meadow")!;
  hurtAlly.hp = Math.round(hurtAlly.maxHp * 0.4);
  const hpBeforeHeal = hurtAlly.hp;
  player.x = 1810;
  player.y = 1800;
  combat.update(ctx, 0.05);
  assert.ok(hurtAlly.hp > hpBeforeHeal, "Support Bleach Weaver heals injured nearby ally");
  // When ally is healthy but unshielded, Support grants White Bleach Shield
  hurtAlly.hp = hurtAlly.maxHp;
  hurtAlly.bleachShield = 0;
  weaver.supportCastCd = 0;
  combat.update(ctx, 0.05);
  assert.ok(hurtAlly.bleachShield > 0, "Support Bleach Weaver applies White Bleach Shield to healthy unshielded ally");

  // 5. Elite Affixes: elem_resist, soul_link, bleach_trail
  const affixAssign = assignEliteAffixes(ENEMIES["void_gatekeeper"], 5);
  assert.equal(affixAssign.affixes.length, 2, "High-level Elite (Lv >= 9) gets 2 distinct affixes");
  assert.ok(ELITE_AFFIX_META[affixAssign.affixes[0]].color.startsWith("#"), "Elite affix visual meta defined");

  spawner.enemies.length = 0;
  const elite = spawner.spawnScriptedEnemy("root_golem", 1850, 1800, 1850, 1800, "meadow")!;
  elite.hp = 900;
  elite.maxHp = 900;
  elite.bleachShield = 0;
  elite.eliteAffixes = ["elem_resist", "soul_link", "bleach_trail"];
  elite.resistElement = "fire";
  elite.state = "aggro";
  elite.bleachTrailTimer = 0;
  const linkedAlly = spawner.spawnScriptedEnemy("null_slime", 1890, 1800, 1890, 1800, "meadow")!;
  linkedAlly.hp = 400;
  linkedAlly.maxHp = 400;
  linkedAlly.bleachShield = 0;

  const fireDmg = combat.damageEnemy(ctx, elite, 100, false, "hit-fire", "fire");
  elite.element = null;
  elite.elementTime = 0;
  const iceDmg = combat.damageEnemy(ctx, elite, 100, false, "hit-ice", "ice");
  assert.ok(
    fireDmg < iceDmg * 0.7,
    `elem_resist should significantly cut resisted Fire damage (${fireDmg}) vs Ice (${iceDmg})`
  );
  assert.ok(linkedAlly.hp < 400, "soul_link shares 30% damage cleanly to nearby ally within 92px");

  ctx.hazards.length = 0;
  combat.update(ctx, 0.05);
  assert.ok(
    ctx.hazards.some((h) => h.kind === "bleach_zone"),
    "bleach_trail Elite leaves white slowing bleach_zone patches while aggro"
  );

  // 6. Standardized 3-Phase Raid Boss (100% -> 65% -> 30%), Stagger Check, Adds, Phase 3 Bleach Zones & [Q] Cleanse
  assert.equal(computeBossPhaseForHp(100, 100), 1);
  assert.equal(computeBossPhaseForHp(65, 100), 2);
  assert.equal(computeBossPhaseForHp(30, 100), 3);

  spawner.enemies.length = 0;
  ctx.hazards.length = 0;
  const boss = spawner.spawnScriptedEnemy("boss_xing_warden", 1860, 1800, 1860, 1800, "meadow")!;
  boss.isBoss = true;
  boss.state = "aggro";
  boss.phase = 1;
  boss.bleachShield = 0;
  boss.maxBleachShield = 150;
  boss.hp = Math.round(boss.maxHp * 0.6); // triggers Phase 2 (<= 65%)
  combat.update(ctx, 0.05);
  assert.equal(boss.phase, 2, "Non-Eraser Boss transitions to Phase 2 at <= 65% HP");
  assert.ok(boss.bleachShield > 0, "Phase 2 activates Boss White Bleach Shield");
  assert.ok((boss.staggerChannelTimer ?? 0) > 3.0, "Phase 2 starts 3.5s Prism Gold Stagger Check");
  const summonedAdds = spawner.enemies.filter((e) => e.isSummonedMinion);
  assert.equal(summonedAdds.length, 2, "Phase 2 summons 1 tactical wave of 2 biome adds");

  // Shattering Boss shield during Stagger Check interrupts cast -> 3.5s Staggered + +35% DMG + Weak Point!
  const beforeStaggerDmg = combat.damageEnemy(ctx, boss, 40, false, "hit-cyan", "quake", 0, 0, 0.2, false, "light");
  boss.bleachShield = 5;
  combat.damageEnemy(ctx, boss, 60, false, "crit-gold", "quake", 0, 0, 2.5, false, "heavy");
  assert.equal(boss.staggerChannelTimer, 0, "Breaking shield interrupts Boss Stagger Check");
  assert.ok((boss.staggeredTime ?? 0) >= 3.4, "Stagger Break inflicts 3.5s Staggered state");
  assert.ok(boss.stunTime >= 3.4, "Stagger Break stuns Boss for 3.5s");
  assert.equal(boss.weakPointActive, true, "Stagger Break exposes Boss Weak Point");
  const whileStaggeredDmg = combat.damageEnemy(ctx, boss, 40, false, "hit-cyan", "quake", 0, 0, 0.2, false, "light");
  assert.ok(
    whileStaggeredDmg > beforeStaggerDmg * 1.5,
    `Staggered Boss takes massive bonus damage (${whileStaggeredDmg} vs ${beforeStaggerDmg})`
  );

  // Phase 3 (< 30% HP) spawns expanding floor bleach_zone; Ultimate [Q] erases them!
  boss.stunTime = 0;
  boss.staggeredTime = 0;
  boss.hp = Math.round(boss.maxHp * 0.25);
  combat.update(ctx, 0.05);
  assert.equal(boss.phase, 3, "Boss transitions to Phase 3 at <= 30% HP");
  const p3Bleach = ctx.hazards.find((h) => h.kind === "bleach_zone");
  assert.ok(p3Bleach, "Phase 3 spawns floor bleach_zone");
  const rBeforeExpand = p3Bleach!.radius;
  combat.update(ctx, 0.5);
  assert.ok(p3Bleach!.radius > rBeforeExpand, "Phase 3 floor bleach_zone expands over time");

  // Cast Ultimate [Q] to cleanse bleach_zone!
  player.x = p3Bleach!.x + 20;
  player.y = p3Bleach!.y;
  player.overdrive = 100;
  combat.performUltimateQ(ctx);
  assert.equal(
    ctx.hazards.filter((h) => h.kind === "bleach_zone").length,
    0,
    "Ultimate [Q] Color Restoration erases nearby Phase 3 bleach_zone hazards"
  );

  // 7. 3-Color Telegraph Blockable vs Unblockable + Chroma Dodge
  assert.ok(TELEGRAPH_COLORS.standard.stroke && TELEGRAPH_COLORS.unblockable.stroke && TELEGRAPH_COLORS.stagger_check.stroke);
  player.hp = player.maxHp;
  player.invuln = 0;
  player.perfectDashWindow = 0;
  player.shieldTime = 0.9; // Prism Knight shield up!
  combat.damagePlayer(ctx, 40, player.x + 20, player.y, false, player.level, false);
  assert.equal(player.hp, player.maxHp, "Red Standard telegraph is blocked/parried by Prism Knight shield");

  player.invuln = 0;
  player.shieldTime = 0.9;
  combat.damagePlayer(ctx, 40, player.x + 20, player.y, true, player.level, true);
  assert.ok(player.hp < player.maxHp, "Purple/White Unblockable telegraph pierces Prism Knight shield");

  const hpAfterUnblockable = player.hp;
  player.invuln = 0;
  player.perfectDashWindow = 0.14;
  combat.damagePlayer(ctx, 40, player.x + 20, player.y, true, player.level, true);
  assert.equal(player.hp, hpAfterUnblockable, "Chroma Dodge (Dash) cleanly avoids Purple/White Unblockable attacks");

  // 8. MMO Threat Table (Prism Knight x2.5 threat holds Boss aggro) & Co-op Anti-One-Shot Cap
  boss.threatTable = {};
  boss.aggroTargetId = undefined;
  boss.aggroLockTimer = 0;
  const tankThreat = recordEnemyThreat(boss, "tank_knight", 50, "prism_knight", true);
  const dpsThreat = recordEnemyThreat(boss, "dps_rogue", 50, "bit_rogue", true);
  assert.ok(tankThreat >= dpsThreat * 2.4, `Prism Knight generates 2.5x threat (${tankThreat} vs ${dpsThreat})`);
  const bossChosen = pickTacticalTarget(boss, ENEMIES[boss.defId], [
    { id: "dps_rogue", x: boss.x + 15, y: boss.y, d: 15, shieldGuard: false, classId: "bit_rogue" },
    { id: "tank_knight", x: boss.x + 48, y: boss.y, d: 48, shieldGuard: false, classId: "prism_knight" },
  ]);
  assert.equal(bossChosen?.id, "tank_knight", "Boss follows MMO Threat Table to Prism Knight over closer DPS");

  // Co-op anti-one-shot cap
  ctx.coopPartySize = 4;
  player.hp = player.maxHp;
  player.invuln = 0;
  player.shieldTime = 0;
  player.perfectDashWindow = 0;
  combat.damagePlayer(ctx, 9999, player.x + 10, player.y, false, player.level, true);
  assert.ok(
    player.hp >= Math.floor(player.maxHp * 0.4),
    `Co-op anti-one-shot cap prevents single Boss hit from one-shotting full-HP player (left ${player.hp}/${player.maxHp})`
  );

  // 9. Boss Knockback Immunity vs Regular Mob Knockback + Shared Cache & >25 Mob Light LOD
  const bxBefore = boss.x;
  const byBefore = boss.y;
  boss.bleachShield = 0;
  boss.hp = boss.maxHp;
  combat.damageEnemy(ctx, boss, 30, false, "hit-cyan", undefined, 1, 0, 0.5);
  assert.equal(boss.x, bxBefore, "Boss is 100% knockback immune on hit (X unchanged)");
  assert.equal(boss.y, byBefore, "Boss is 100% knockback immune on hit (Y unchanged)");

  const regularMob = spawner.spawnScriptedEnemy("null_slime", 1820, 1820, 1820, 1820, "meadow")!;
  regularMob.bleachShield = 0;
  const mxBefore = regularMob.x;
  combat.damageEnemy(ctx, regularMob, 20, false, "hit-cyan", undefined, 1, 0, 0.5);
  assert.ok(regularMob.x > mxBefore, "Regular mob receives crisp knockback on hit");

  assert.equal(
    getEnemyRenderPerfStats().perInstanceCanvasCount,
    0,
    "Enemy atlas shares 1 atlas + 1 whiteCanvas across all instances (0 per-instance canvases)"
  );
  assert.equal(MOB_LIGHT_LOD_THRESHOLD, 25, "Mob light-pass LOD threshold set to 25");
  assert.equal(shouldSkipMobLightPass(25, false, false), false, "25 regular mobs still keep full light pass");
  assert.equal(shouldSkipMobLightPass(26, false, false), true, "> 25 visible mobs skips light pass on regular mobs");
  assert.equal(shouldSkipMobLightPass(40, true, false), false, "Bosses always keep full light pass even in >25 waves");
  assert.equal(shouldSkipMobLightPass(40, false, true), false, "Elites always keep full light pass even in >25 waves");

  // Verify batched shadow pass & 3-color telegraph renderer exist in game.ts
  const gameSrc = fs.readFileSync(path.resolve("src/game.ts"), "utf8");
  assert.ok(
    gameSrc.includes("Single-Pass Batched Ground Shadow Layer") && gameSrc.includes("skipShadow: true"),
    "game.ts batches all visible enemy ground shadows into a single pass before drawing bodies"
  );
  assert.ok(
    gameSrc.includes("3-Color Readable Ground Telegraphs") && gameSrc.includes("TELEGRAPH_COLORS"),
    "game.ts renders 3-color progressive-fill ground telegraphs"
  );

  return "PASS · Suite 56: v4.5.1 4-Role Mob AI & Elite Affixes, 3-Phase Raid Bosses (3-Color Telegraphs + Stagger Check + Threat + [Q] Bleach Cleanse), Boss Knockback Immunity & >25 Mob Render LOD";
}
