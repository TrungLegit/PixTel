import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import WebSocket from "ws";
import { BgmSequencer, BGM_TRACKS } from "../src/audio/bgmSequencer";
import { ChiptuneSynth } from "../src/audio/chiptuneSynth";
import { CLASSES, getClassResource } from "../src/data/classes";
import { ENEMIES } from "../src/data/enemies";
import { TILE_SIZE } from "../src/data/worldConfig";
import { PixTelOpenWorldGame } from "../src/game";
import { ColorRestorationSystem } from "../src/graphics/colorRestoration";
import {
  CoopClient,
  compactPlayerSnapshot,
  isIdleDirtyCheckEligible,
  matchesCompactIdlePlayer,
  type WebSocketLike,
} from "../src/net/coopClient";
import type { PlayerNetSnapshot, WsServerToClientMsg } from "../src/net/protocol";
import { CombatSystem, type CombatContext } from "../src/systems/combat";
import { ItemEffectSystem } from "../src/systems/ItemEffectSystem";
import { InventorySystem, recalculatePlayerStats } from "../src/systems/inventorySystem";
import {
  decayEnemyThreat,
  pickTacticalTarget,
  recordEnemyThreat,
  type TargetCandidate,
} from "../src/systems/mobTactics";
import { QuestSystem } from "../src/systems/questSystem";
import { HudUI } from "../src/ui/HUD";
import { VfxManager } from "../src/vfx/vfxManager";
import type { ActiveBossLock, EnemyEntity, HazardEntity, PlayerEntity, ProjectileEntity, TurretEntity } from "../src/world/entities";
import { WorldSpawner } from "../src/world/spawner";
import { WorldMap } from "../src/world/worldMap";
import { startCoopServer } from "../server/coopServer";
import { InMemoryPlayerDataRepository } from "../server/inMemoryRepository";

function createTestPlayer(classId: "prism_knight" | "pixel_tinker" | "chroma_ranger" = "prism_knight"): PlayerEntity {
  const cdef = CLASSES.find((c) => c.id === classId)!;
  return {
    classId,
    x: 50 * TILE_SIZE,
    y: 50 * TILE_SIZE,
    vx: 0,
    vy: 0,
    facing: 1,
    facingDir: "right",
    aimAngle: 0,
    radius: 5.5,
    level: 12,
    xp: 0,
    xpNext: 800,
    statPoints: 0,
    allocatedStats: { str: 0, vit: 0, agi: 0, crt: 0 },
    hp: cdef.baseStats.hp,
    maxHp: cdef.baseStats.hp,
    atk: 45,
    def: 12,
    spd: cdef.baseStats.spd,
    crit: 22,
    critMult: 1.9,
    elementBonus: 15,
    stamina: cdef.resource.max,
    maxStamina: cdef.resource.max,
    staminaRegenDelay: 0,
    exhausted: false,
    sprinting: false,
    overdrive: 0,
    atkCd: 0,
    skillCd: 0,
    dashCd: 0,
    comboStep: 0,
    comboTimer: 0,
    chargeTime: 0,
    charging: false,
    invuln: 0,
    hitFlash: 0,
    dashing: 0,
    dashVx: 0,
    dashVy: 0,
    shieldTime: 0,
    stormTime: 0,
    stormTick: 0,
    cloneTime: 0,
    droneTime: 0,
    droneTick: 0,
    elementIdx: 0,
    walkTime: 0,
    attackAnimTime: 0,
    attackAnimDuration: 0.24,
    attackAnimKind: "slash_1",
    attackAnimAngle: 0,
    staminaCostPct: 0,
    poiseBreakPct: 0,
    skillCdPct: 0,
    hasOrbitGrimoire: false,
    hasReactionAmp: false,
    hasVoidSiphon: false,
    hasWindDancer: false,
    hasChromaBlessing: false,
    hasQuakeImpact: false,
    hasRestoredPrismSurge: false,
    hasEnergySiphon: false,
    hasSetResonance: false,
    grimoireTimer: 0.1,
    perfectDashWindow: 0,
    chromaCounterTimer: 0,
    dashComboPreserveTimer: 0,
    quickChargeTimer: 0,
    tectonicChargeBonus: false,
    chromaGustTime: 0,
    chromaBloomBonusTime: 0,
    totemSurgeElement: null,
    totemSurgeTimer: 0,
    bleachDebuffTime: 0,
    speedBuffTime: 0,
    speedBuffPct: 0,
    atkBuffTime: 0,
    atkBuffPct: 0,
    atkBuffCrit: 0,
    defBuffTime: 0,
    defBuffPct: 0,
    aegisTime: 0,
    coatingTime: 0,
    coatingElement: null,
    respawnWaypointId: "wp_town",
  };
}

function makeEnemy(uid: number, defId: string, x: number, y: number): EnemyEntity {
  const edef = ENEMIES[defId] ?? ENEMIES.null_slime;
  return {
    uid,
    defId,
    campId: "wave2_test",
    biome: edef.biome,
    x,
    y,
    homeX: x,
    homeY: y,
    vx: 0,
    vy: 0,
    facing: 1,
    facingDir: "down",
    radius: edef.radius,
    hp: 4000,
    maxHp: 4000,
    atk: edef.atk,
    def: edef.def,
    spd: edef.spd,
    level: edef.level,
    isBoss: !!edef.isBoss,
    isWorldBoss: !!edef.isWorldBoss,
    state: "aggro",
    patrolTargetX: x,
    patrolTargetY: y,
    patrolWait: 1,
    aiTimer: 10,
    specialTimer: 10,
    phase: 1,
    hitFlash: 0,
    walkTime: 0,
    animKind: "idle",
    animTime: 0,
    animDuration: 0.4,
    animAngle: 0,
    animImpactDone: false,
    dashVx: 0,
    dashVy: 0,
    dashTime: 0,
    guardTime: 0,
    skillCycle: 0,
    element: null,
    elementTime: 0,
    reactionIcd: 0,
    burnTime: 0,
    burnTick: 0,
    slowTime: 0,
    poisonTime: 0,
    poisonTick: 0,
    rootTime: 0,
    stunTime: 0,
    vulnTime: 0,
    critVulnTime: 0,
    normalAmpTime: 0,
    disruptTime: 0,
    blightDecayTime: 0,
    chromaSlowBonusTime: 0,
    enrageBuffTime: 0,
    bleachShield: edef.bleachShield ?? 0,
    maxBleachShield: edef.bleachShield ?? 0,
    totemChannelTimer: 0,
  };
}

function makeSnapshot(overrides: Partial<PlayerNetSnapshot> = {}): PlayerNetSnapshot {
  return {
    id: "p_wave2",
    name: "Wave2Hero",
    classId: "prism_knight",
    level: 12,
    x: 800.1234,
    y: 640.9876,
    aimAngle: 0.78539,
    facing: 1,
    facingDir: "right",
    hp: 165.4,
    maxHp: 165,
    shieldHp: 0,
    shieldMaxHp: 0,
    overdrive: 40,
    animState: "idle",
    walkTime: 0,
    attackAnimTime: 0,
    attackAnimKind: "slash_1",
    dashing: 0,
    charging: false,
    shieldTime: 0,
    stormTime: 0,
    cloneTime: 0,
    droneTime: 0,
    equip: { helmet: null, armor: null, weapon: null, accessory: null },
    mapId: "town",
    ...overrides,
  };
}

export async function runPerfWave2Tests(
  makeMockCanvas: (w?: number, h?: number) => HTMLCanvasElement
): Promise<string> {
  // 1. Vite Chunking, Lazy Pre-Game Entry & PWA Service Worker Invariants
  const viteCfg = fs.readFileSync(path.resolve("vite.config.ts"), "utf8");
  assert.ok(
    viteCfg.includes("/src/systems/mobTactics.ts") && viteCfg.includes('return "game-world"'),
    "vite.config.ts groups mobTactics.ts with game-world to break circular chunk cycle"
  );
  assert.ok(
    viteCfg.includes("/src/ui/theme/palette.ts") &&
      viteCfg.includes("/src/vfx/uiRarityFx.ts") &&
      viteCfg.includes('return "game-graphics"'),
    "vite.config.ts groups palette.ts & uiRarityFx.ts cleanly in game-graphics"
  );
  assert.ok(
    viteCfg.includes("/src/game.ts") && viteCfg.includes('return "game-engine"') && viteCfg.includes('return "game-hud"'),
    "vite.config.ts splits heavy runtime modules into game-engine and game-hud chunks"
  );

  const mainSrc = fs.readFileSync(path.resolve("src/main.ts"), "utf8");
  for (const modPath of ["./ui/HomeScreen", "./ui/ClassSelect", "./ui/AuthModal", "./ui/RenameModal"]) {
    assert.ok(mainSrc.includes(`import("${modPath}")`), `src/main.ts dynamically imports ${modPath}`);
  }
  assert.ok(
    mainSrc.includes("__pixtelUi") && mainSrc.includes("hud-save-sync-state"),
    "src/main.ts preserves ?cinema=1 window.__pixtelUi hook and save-sync indicator"
  );

  const swSrc = fs.readFileSync(path.resolve("public/sw.js"), "utf8");
  assert.ok(
    swSrc.includes('path.includes("/api/")') &&
      swSrc.includes('path.endsWith("/version.json")') &&
      swSrc.includes('req.headers.has("range")'),
    "public/sw.js bypasses /api/, /version.json, and Range requests"
  );
  assert.ok(
    swSrc.includes('path.includes("/sfx/")') && swSrc.includes("cachePutSafe"),
    "public/sw.js retains Cache-First /sfx/ audio caching with quota-safe writes"
  );

  // 2. Static Guard Rules & Hot-Loop Allocation/Math.hypot Elimination
  const gameBuf = fs.readFileSync(path.resolve("src/game.ts"));
  const gameText = gameBuf.toString("utf8");
  let crlfCount = 0;
  let lfCount = 0;
  for (let i = 0; i < gameBuf.length; i++) {
    if (gameBuf[i] === 0x0a) {
      lfCount++;
      if (i > 0 && gameBuf[i - 1] === 0x0d) crlfCount++;
    }
  }
  assert.equal(lfCount - crlfCount, 0, "src/game.ts strictly preserves CRLF line endings (0 LF-only lines)");

  const combatSrc = fs.readFileSync(path.resolve("src/systems/combat.ts"), "utf8");
  const itemFxSrc = fs.readFileSync(path.resolve("src/systems/ItemEffectSystem.ts"), "utf8");
  const mobTacticsSrc = fs.readFileSync(path.resolve("src/systems/mobTactics.ts"), "utf8");
  assert.equal(/\bMath\.hypot\s*\(/.test(gameText), false, "src/game.ts eliminates Math.hypot in hot paths");
  assert.equal(/\bMath\.hypot\s*\(/.test(combatSrc), false, "src/systems/combat.ts eliminates Math.hypot");
  assert.equal(/\bMath\.hypot\s*\(/.test(itemFxSrc), false, "src/systems/ItemEffectSystem.ts eliminates Math.hypot");
  assert.equal(/\bMath\.hypot\s*\(/.test(mobTacticsSrc), false, "src/systems/mobTactics.ts eliminates Math.hypot");

  const hudCss = fs.readFileSync(path.resolve("src/ui/hudPreGameRedesign.css"), "utf8");
  assert.equal(/backdrop-filter\s*:/.test(hudCss), false, "hudPreGameRedesign.css keeps zero literal backdrop-filter");
  const chatSrc = fs.readFileSync(path.resolve("src/ui/ChatPanel.ts"), "utf8");
  assert.ok(chatSrc.includes("MAX_CHAT_DOM_MESSAGES"), "ChatPanel.ts enforces bounded DOM message count");

  // 3. Combat Hotloop Parity, Mob Tactics, ItemEffect Cache & v4.5.3 Resource/Overdrive Invariants
  const flanker = makeEnemy(1, "ash_wolf", 100, 100);
  flanker.mobRole = "flanker";
  const cands: TargetCandidate[] = [
    { id: "knight", x: 140, y: 100, d: 40, shieldGuard: false, classId: "prism_knight" },
    { id: "mage", x: 190, y: 100, d: 90, shieldGuard: false, classId: "chroma_mage" },
  ];
  assert.equal(
    pickTacticalTarget(flanker, ENEMIES.ash_wolf, cands)?.id,
    "mage",
    "Flanker still bypasses unshielded Knight to dive backline Mage"
  );
  cands[0].shieldGuard = true;
  assert.equal(
    pickTacticalTarget(flanker, ENEMIES.ash_wolf, cands)?.id,
    "knight",
    "Active Shield Guard [E] still peels Flanker back to Prism Knight"
  );
  const boss = makeEnemy(2, "boss_warden", 200, 200);
  boss.isBoss = true;
  recordEnemyThreat(boss, "knight", 100, "prism_knight", true);
  assert.equal(boss.threatTable?.knight, 250, "Prism Knight threat skill retains 2.5x multiplier");
  decayEnemyThreat(boss, 200);
  assert.equal(boss.threatTable?.knight, undefined, "decayEnemyThreat cleans entries below 0.5 cleanly");

  const inv = new InventorySystem();
  inv.resetStarterKit();
  for (const id of ["ars_hlm_tidecaller_circlet", "ars_arm_stormscale_coat", "ars_rng_cyclone_band"]) {
    inv.addItem(id, 1);
    const inst = inv.bag.find((b) => b.defId === id);
    if (inst) inv.equipFromBag(inst.uid, "prism_knight", 25);
  }
  const fxSys = new ItemEffectSystem();
  const world = new WorldMap();
  const spawner = new WorldSpawner();
  spawner.reset();
  spawner.enemies.length = 0;
  for (let i = 0; i < 30; i++) {
    spawner.enemies.push(makeEnemy(100 + i, "null_slime", 50 * TILE_SIZE + (i % 5) * 18, 50 * TILE_SIZE + Math.floor(i / 5) * 18));
  }
  const colorSys = new ColorRestorationSystem();
  colorSys.reset();
  const quests = new QuestSystem();
  quests.reset();
  const combat = new CombatSystem();
  const player = createTestPlayer("prism_knight");
  recalculatePlayerStats(player, inv, false);
  const projectiles: ProjectileEntity[] = [];
  const turrets: TurretEntity[] = [];
  const hazards: HazardEntity[] = [];
  let bossLock: ActiveBossLock | null = null;
  const ctx: CombatContext = {
    player,
    world,
    spawner,
    vfx: {
      spawnLive: () => null,
      spawnPooled: () => null,
      spawnDamageText: () => {},
      spawnPixelDot: () => {},
      clearAll: () => {},
      update: () => {},
    } as unknown as CombatContext["vfx"],
    colorSys,
    inv,
    quests,
    projectiles,
    turrets,
    hazards,
    addShake: () => {},
    addHitstop: () => {},
    notify: () => {},
    onGainXp: () => {},
    getBossLock: () => bossLock,
    onBossLockTrigger: () => {},
    onBossDefeated: () => {},
    onPlayerDefeated: () => {},
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0, reactionsTriggered: 0 },
  };
  const passivesBefore = fxSys.getEquippedPassiveIds(inv, "prism_knight");
  assert.equal(fxSys.getEquippedPassiveIds(inv, "prism_knight"), passivesBefore, "ItemEffectSystem reuses cached passive Set");
  fxSys.update(ctx, 0.5);
  assert.equal(fxSys.activeSetAura?.setId, "set_tempest_tide", "ItemEffectSystem resolves 3-piece Tempest Tide set aura");

  // Swap-and-pop enemy kill + projectile pool + v4.5.3 Overdrive anti-double-grant check
  player.overdrive = 0;
  player.skillCd = 0;
  const savedAcc = inv.equipment.accessory;
  delete inv.equipment.accessory; // Isolate from volt_cd_refund (+4 Q on crit)
  const origRandom = Math.random;
  Math.random = () => 0.99;
  try {
    combat.performSkillE(ctx);
  } finally {
    Math.random = origRandom;
    if (savedAcc) inv.equipment.accessory = savedAcc;
  }
  const expectedSkillOd = getClassResource("prism_knight").overdriveGain.skillE;
  assert.equal(
    Math.round(player.overdrive),
    expectedSkillOd,
    "Skill [E] grants exact v4.5.3 Overdrive without LMB double-grant"
  );
  // Step combat 120 ticks with active piercing/homing projectiles
  projectiles.push({
    uid: 9991,
    owner: "player",
    x: player.x,
    y: player.y,
    vx: 220,
    vy: 0,
    angle: 0,
    radius: 6,
    damage: 30,
    crit: false,
    pierce: 3,
    homing: true,
    life: 0,
    maxLife: 0.8,
    preset: "proj-amber",
    element: "volt",
    hitSet: new Set(),
  });
  for (let i = 0; i < 120; i++) {
    combat.update(ctx, 1 / 60);
  }
  assert.equal(projectiles.length, 0, "Expired projectiles are swap-compacted cleanly");

  // Tinker +40% ĐN turret regen parity via PixTelOpenWorldGame
  const tinkerGame = new PixTelOpenWorldGame(makeMockCanvas(320, 180), {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: () => {},
    onBossVictory: () => {},
  });
  tinkerGame.startNewGame("pixel_tinker", false, "Wave2Tinker", false);
  tinkerGame.activeModal = null;
  tinkerGame.tutorialActive = false;
  tinkerGame.player.stamina = 40;
  tinkerGame.player.staminaRegenDelay = 0;
  tinkerGame.turrets.push({
    uid: 777,
    x: tinkerGame.player.x + 32,
    y: tinkerGame.player.y,
    hp: 100,
    maxHp: 100,
    life: 0,
    maxLife: 12,
    fireCd: 1,
    overclockTime: 0,
    angle: 0,
    hitFlash: 0,
  });
  tinkerGame.step(0.5);
  assert.equal(tinkerGame.player.tinkerTurretHaste, true, "Tinker near turret activates +40% ĐN regen boost");
  assert.ok(tinkerGame.player.stamina >= 51.1, `Tinker boosted ĐN regen (${tinkerGame.player.stamina.toFixed(2)} >= 51.1)`);

  // 4. VfxManager Alpha State Tracking & ColorRestoration Incremental Ring Parity
  const vfx = new VfxManager(320, 180);
  vfx.warmup();
  const alphaLog: Array<{ op: string; alpha: number }> = [];
  let gComp = "source-over";
  let gAlpha = 1;
  const stack: Array<{ op: string; alpha: number }> = [];
  const vfxCtx = {
    imageSmoothingEnabled: false,
    fillStyle: "",
    get globalCompositeOperation() { return gComp; },
    set globalCompositeOperation(v: string) { gComp = v; },
    get globalAlpha() { return gAlpha; },
    set globalAlpha(v: number) { gAlpha = v; },
    save() { stack.push({ op: gComp, alpha: gAlpha }); },
    restore() {
      const top = stack.pop();
      if (top) { gComp = top.op; gAlpha = top.alpha; }
    },
    translate() {},
    rotate() {},
    scale() {},
    fillRect() {},
    drawImage() {
      alphaLog.push({ op: gComp, alpha: gAlpha });
    },
  } as unknown as CanvasRenderingContext2D;

  vfx.spawnPooled("hit-cyan", { x: 100, y: 80, alpha: 0.5, angle: 0 });
  vfx.spawnPooled("hit-cyan", { x: 120, y: 80, alpha: 0.8, angle: 0.5 });
  vfx.spawnPooled("hit-cyan", { x: 140, y: 80, alpha: 1.0, angle: 0 });
  vfx.drawLayer(vfxCtx, 0, 0, "front");
  const colorAlphas = alphaLog.filter((e) => e.op === "source-over").map((e) => e.alpha);
  const lightAlphas = alphaLog.filter((e) => e.op === "lighter").map((e) => e.alpha);
  assert.deepEqual(colorAlphas, [0.5, 0.8, 1.0], "VfxManager drawLayer preserves color globalAlpha across rotated saves");
  assert.deepEqual(lightAlphas, [0.5, 0.8, 1.0], "VfxManager drawBatchedLightList preserves lighter globalAlpha across rotated saves");

  const ringColor = new ColorRestorationSystem();
  ringColor.reset();
  const refColor = new ColorRestorationSystem();
  refColor.reset();
  ringColor.triggerWave(1100, 1100, 84, 240);
  for (let i = 0; i < 40; i++) ringColor.update(0.05);
  refColor.revealInstant(1100, 1100, 84);
  assert.equal(ringColor.waves.length, 0, "ColorRestorationSystem swaps out completed waves");
  assert.equal(ringColor.restoredCount, refColor.restoredCount, "Incremental _revealRing matches full revealInstant coverage");

  // 5. WebAudio Shared Buffer Reuse & Node Disconnect Cleanup
  let bufferCreates = 0;
  let oscCreated = 0;
  let srcCreated = 0;
  let disconnectedCount = 0;
  const endedCbs: Array<() => void> = [];
  const mkParam = () => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
    cancelScheduledValues() {},
  });
  const mockAudioCtx = {
    state: "running",
    currentTime: 0,
    sampleRate: 22050,
    destination: {},
    createGain: () => ({ gain: mkParam(), connect() {}, disconnect() { disconnectedCount++; } }),
    createDynamicsCompressor: () => ({
      threshold: mkParam(), knee: mkParam(), ratio: mkParam(), attack: mkParam(), release: mkParam(),
      connect() {}, disconnect() { disconnectedCount++; },
    }),
    createBiquadFilter: () => ({ type: "lowpass", frequency: mkParam(), Q: mkParam(), connect() {}, disconnect() { disconnectedCount++; } }),
    createStereoPanner: () => ({ pan: mkParam(), connect() {}, disconnect() { disconnectedCount++; } }),
    createBuffer: (_ch: number, len: number) => {
      bufferCreates++;
      const arr = new Float32Array(len);
      return { getChannelData: () => arr };
    },
    createOscillator: () => {
      oscCreated++;
      const n: Record<string, unknown> = {
        type: "sine",
        frequency: mkParam(),
        detune: mkParam(),
        onended: null as (() => void) | null,
        connect() {},
        disconnect() { disconnectedCount++; },
        start() {},
        stop() {},
      };
      endedCbs.push(() => {
        if (typeof n.onended === "function") (n.onended as () => void)();
      });
      return n;
    },
    createBufferSource: () => {
      srcCreated++;
      const n: Record<string, unknown> = {
        buffer: null,
        onended: null as (() => void) | null,
        connect() {},
        disconnect() { disconnectedCount++; },
        start() {},
        stop() {},
      };
      endedCbs.push(() => {
        if (typeof n.onended === "function") (n.onended as () => void)();
      });
      return n;
    },
  } as unknown as AudioContext;

  const seq = new BgmSequencer({
    storage: { getItem: () => null, setItem: () => {} },
    contextFactory: () => mockAudioCtx,
  });
  seq.unlock();
  seq.setTrack("login");
  const seqInternals = seq as unknown as {
    timer: ReturnType<typeof setInterval> | null;
    tickStep: (spec: typeof BGM_TRACKS["login"]) => void;
  };
  if (seqInternals.timer) {
    clearInterval(seqInternals.timer);
    seqInternals.timer = null;
  }
  const buffersAfterInit = bufferCreates;
  for (let s = 0; s < 128; s++) {
    mockAudioCtx.currentTime += 0.1;
    seqInternals.tickStep(s < 64 ? BGM_TRACKS.login : BGM_TRACKS.boss);
  }
  assert.equal(bufferCreates, buffersAfterInit, "BgmSequencer creates 0 AudioBuffers across 128 steps");
  const synth = new ChiptuneSynth({
    contextFactory: () => mockAudioCtx,
    storage: { getItem: () => null, setItem: () => {} },
    autoBindDom: false,
  });
  synth.unlock();
  const buffersAfterSynthInit = bufferCreates;
  for (let i = 0; i < 20; i++) {
    synth.resetTelemetry();
    synth.playDash();
    synth.playExplosion();
  }
  assert.equal(bufferCreates, buffersAfterSynthInit, "ChiptuneSynth reuses shared noise buffers across SFX calls");
  for (const cb of endedCbs) cb();
  assert.ok(
    disconnectedCount >= (oscCreated + srcCreated - 2) * 2,
    `WebAudio transient voices disconnect on ended (${disconnectedCount} disconnects for ${oscCreated + srcCreated} sources)`
  );
  seq.stop();

  // 6. HUD Minimap Static Offscreen Layer Reuse
  const origDoc = globalThis.document;
  let staticLayerFillRects = 0;
  let mainMinimapDrawImages = 0;
  const createdCanvases: unknown[] = [];
  const makeHudDomEl = (id: string, isStatic = false): Record<string, unknown> => {
    const classSet = new Set<string>();
    const ctx = {
      fillStyle: "",
      strokeStyle: "",
      globalAlpha: 1,
      imageSmoothingEnabled: false,
      lineWidth: 1,
      fillRect: () => { if (isStatic) staticLayerFillRects++; },
      clearRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      clip: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      drawImage: () => { if (id === "minimap-canvas") mainMinimapDrawImages++; },
      createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: () => {},
    };
    return {
      id,
      width: id === "minimap-canvas" ? 132 : 48,
      height: id === "minimap-canvas" ? 132 : 48,
      style: {},
      dataset: {},
      classList: {
        add: (...cs: string[]) => cs.forEach((c) => classSet.add(c)),
        remove: (...cs: string[]) => cs.forEach((c) => classSet.delete(c)),
        toggle: (c: string, force?: boolean) => {
          if (force === true) { classSet.add(c); return true; }
          if (force === false) { classSet.delete(c); return false; }
          if (classSet.has(c)) { classSet.delete(c); return false; }
          classSet.add(c); return true;
        },
        contains: (c: string) => classSet.has(c),
      },
      parentElement: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, insertBefore() {}, appendChild() {} },
      addEventListener: () => {},
      setAttribute: () => {},
      getAttribute: () => null,
      appendChild: (c: unknown) => c,
      insertBefore: (c: unknown) => c,
      querySelector: () => null,
      querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 132, bottom: 132, width: 132, height: 132 }),
      getContext: () => ctx,
    };
  };
  const hudDomMap = new Map<string, Record<string, unknown>>();
  try {
    (globalThis as Record<string, unknown>).document = {
      activeElement: null,
      fullscreenElement: null,
      hidden: false,
      documentElement: makeHudDomEl("html"),
      body: makeHudDomEl("body"),
      addEventListener: () => {},
      getElementById: (id: string) => {
        let el = hudDomMap.get(id);
        if (!el) {
          el = makeHudDomEl(id);
          hudDomMap.set(id, el);
        }
        return el;
      },
      querySelectorAll: () => [],
      createElement: (tag: string) => {
        const el = makeHudDomEl(tag, tag === "canvas");
        if (tag === "canvas") createdCanvases.push(el);
        return el;
      },
    };
    const hudGame = new PixTelOpenWorldGame(makeMockCanvas(320, 180), {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    hudGame.startNewGame("prism_knight", false, "MinimapHero", false);
    hudGame.running = true;
    hudGame.activeModal = null;
    const hud = new HudUI(hudGame);
    const drawMinimap = (hud as unknown as { _drawMinimap: () => void })._drawMinimap.bind(hud);

    drawMinimap();
    const fillsAfterFirst = staticLayerFillRects;
    assert.ok(fillsAfterFirst > 0, "First _drawMinimap() renders static layer into cached canvas");
    for (let i = 0; i < 10; i++) drawMinimap();
    assert.equal(staticLayerFillRects, fillsAfterFirst, "Subsequent _drawMinimap() frames reuse static layer (0 extra static fills)");
    assert.equal(mainMinimapDrawImages, 11, "Every _drawMinimap() frame blits cached static layer in 1 drawImage");

    const newlyRestored = hudGame.colorSys.revealInstant(120 * TILE_SIZE, 120 * TILE_SIZE, 64);
    assert.ok(newlyRestored > 0, "revealInstant restores previously bleached tiles");
    drawMinimap();
    assert.ok(staticLayerFillRects > fillsAfterFirst, "Color restoration change invalidates & re-bakes static minimap layer");
  } finally {
    (globalThis as Record<string, unknown>).document = origDoc;
  }

  // 7. Co-op Snapshot Compaction, Idle Dirty-Check & Server WS Backpressure Guard
  const rawSnap = makeSnapshot({ x: 800.24, y: 640.74, aimAngle: 1.2345 });
  const compacted = compactPlayerSnapshot(rawSnap);
  assert.equal(compacted.x, 800, "compactPlayerSnapshot quantizes x to 0.5px");
  assert.equal(compacted.y, 640.5, "compactPlayerSnapshot quantizes y to 0.5px");
  assert.equal(compacted.aimAngle, 1.2, "compactPlayerSnapshot quantizes aimAngle to 0.1rad");
  assert.equal(isIdleDirtyCheckEligible(rawSnap), true, "Clean idle snapshot is eligible for dirty-check skip");
  assert.equal(isIdleDirtyCheckEligible(makeSnapshot({ downed: true })), false, "Downed snapshot never skipped by idle dirty-check");
  assert.equal(isIdleDirtyCheckEligible(makeSnapshot({ animState: "attack" })), false, "Active attack never skipped");
  assert.equal(matchesCompactIdlePlayer(rawSnap, compacted), true, "Quantized identical frame matches cached snapshot");

  let sentPkts = 0;
  const mockSock: WebSocketLike = {
    readyState: 1,
    send: () => { sentPkts++; },
    close: () => {},
    onopen: null,
    onmessage: null,
    onerror: null,
    onclose: null,
  };
  const coopClient = new CoopClient(
    { onStatusChange: () => {}, onPacket: () => {}, onPeerJoined: () => {}, onPeerLeft: () => {} },
    () => mockSock,
    { disableCloudRelay: true, disablePeerJs: true }
  );
  coopClient.mode = "ws";
  coopClient.status = "connected";
  (coopClient as unknown as { ws: WebSocketLike }).ws = mockSock;
  for (let i = 0; i < 10; i++) {
    coopClient.send({ type: "player_state", mapId: "town", player: makeSnapshot() });
  }
  assert.equal(sentPkts, 1, "CoopClient deduplicates identical idle player_state frames within 2s heartbeat");
  coopClient.send({ type: "player_state", mapId: "town", player: makeSnapshot({ x: 805 }) });
  assert.equal(sentPkts, 2, "CoopClient immediately sends when player moves");
  coopClient.send({ type: "player_state", mapId: "town", player: makeSnapshot({ x: 805, downed: true, hp: 0 }) });
  assert.equal(sentPkts, 3, "CoopClient immediately sends when player is downed");
  coopClient.disconnect();

  // Live WS Server Backpressure Guard (>128 KB skips non-critical world_state while delivering chat_message)
  const repo = new InMemoryPlayerDataRepository();
  const srv = await startCoopServer(0, "127.0.0.1", { repository: repo, accountVerifier: repo });
  try {
    const wsUrl = `ws://127.0.0.1:${srv.port}`;
    const hostMsgs: WsServerToClientMsg[] = [];
    const guestMsgs: WsServerToClientMsg[] = [];
    const hostWs = new WebSocket(wsUrl);
    const guestWs = new WebSocket(wsUrl);
    await Promise.all([
      new Promise<void>((res) => hostWs.once("open", () => res())),
      new Promise<void>((res) => guestWs.once("open", () => res())),
    ]);
    hostWs.on("message", (d) => hostMsgs.push(JSON.parse(String(d)) as WsServerToClientMsg));
    guestWs.on("message", (d) => guestMsgs.push(JSON.parse(String(d)) as WsServerToClientMsg));

    const waitUntil = async (fn: () => boolean, ms = 4000) => {
      const start = Date.now();
      while (!fn()) {
        if (Date.now() - start > ms) throw new Error("waitUntil timeout in perfWave2Tests");
        await new Promise((r) => setTimeout(r, 10));
      }
    };

    hostWs.send(JSON.stringify({ op: "create_room", name: "BpHost" }));
    await waitUntil(() => hostMsgs.some((m) => m.op === "room_ready"));
    const roomReady = hostMsgs.find((m) => m.op === "room_ready") as Extract<WsServerToClientMsg, { op: "room_ready" }>;
    guestWs.send(JSON.stringify({ op: "join_room", roomCode: roomReady.roomCode, name: "BpGuest" }));
    await waitUntil(() => guestMsgs.some((m) => m.op === "room_ready"));
    const guestReady = guestMsgs.find((m) => m.op === "room_ready") as Extract<WsServerToClientMsg, { op: "room_ready" }>;

    const room = srv.rooms.get(roomReady.roomCode);
    const guestPeer = room?.members.get(guestReady.clientId);
    assert.ok(guestPeer, "Guest peer registered in server room");
    // Simulate congested mobile WS send buffer (> 128 KB) on guest socket
    Object.defineProperty(guestPeer!.ws, "bufferedAmount", { value: 256 * 1024, configurable: true });

    hostWs.send(
      JSON.stringify({
        op: "relay",
        packet: {
          type: "world_state",
          mapId: "town",
          enemies: [],
          totems: [],
          enemyProjectiles: [],
          hazards: [],
          bossLock: null,
        },
      })
    );
    hostWs.send(
      JSON.stringify({
        op: "relay",
        packet: {
          type: "chat_message",
          channel: "party",
          senderName: "BpHost",
          text: "CRITICAL_PARTY_MSG",
          sentAt: Date.now(),
        },
      })
    );

    await waitUntil(() =>
      guestMsgs.some((m) => m.op === "relay" && m.packet.type === "chat_message")
    );
    assert.equal(
      guestMsgs.some((m) => m.op === "relay" && m.packet.type === "world_state"),
      false,
      "coopServer drops non-critical world_state under >128KB WebSocket backpressure"
    );
    assert.equal(
      guestMsgs.some((m) => m.op === "relay" && m.packet.type === "chat_message"),
      true,
      "coopServer delivers critical chat_message even under WebSocket backpressure"
    );

    hostWs.close();
    guestWs.close();
  } finally {
    await srv.close();
  }

  return "PASS · Suite 59: Wave 2 Performance Swarm Invariants (Chunk DAG/SW, Combat Hotloop/Overdrive, VFX Alpha & Ring Cache, Audio Node Cleanup, HUD Minimap Cache & WS Compaction/Backpressure)";
}
