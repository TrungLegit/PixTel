import assert from "node:assert/strict";
import {
  Painter,
  Rng,
  createFrame,
  createFx,
} from "../src/vfx/pixelfx/core/index.js";
import { zigzag } from "../src/vfx/pixelfx/fx/lightning/_lib.js";
import { smear } from "../src/vfx/pixelfx/fx/melee/_lib.js";
import { PIXELFX_MODS, VfxManager } from "../src/vfx/vfxManager";
import { ChiptuneSynth } from "../src/audio/chiptuneSynth";
import { BgmSequencer } from "../src/audio/bgmSequencer";
import { PixTelOpenWorldGame, type ModalId } from "../src/game";
import { ITEMS } from "../src/data/items";
import { handleAsyncModalLoadFailure } from "../src/utils/modalErrorRecovery";

export async function runCrashResilienceTests(
  results: string[],
  makeMockCanvas: () => unknown
): Promise<void> {
  // 1. Painter.line() & Painter.each() cannot hang on NaN, ±Infinity, or extreme coords
  {
    const frame = createFrame(120, 120, 0, 0);
    const painter = new Painter(frame);
    const t0 = performance.now();
    painter.line(Number.NaN, 0, 10, 10, 0xffffffff);
    painter.line(0, 0, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0xffffffff);
    painter.line(-1e12, -1e12, 1e12, 1e12, 0xffffffff);
    painter.each(Number.NaN, 0, 10, 10, () => {
      throw new Error("Painter.each should not invoke callback for NaN bounds");
    });
    painter.each(0, Number.NEGATIVE_INFINITY, 10, 10, () => {
      throw new Error("Painter.each should not invoke callback for -Infinity bounds");
    });
    painter.place(Number.NaN, Number.POSITIVE_INFINITY, false, Number.NaN);
    painter.disc(0, 0, 4, 0xffffffff, 0.5);
    const elapsedMs = performance.now() - t0;
    assert.ok(elapsedMs < 80, `Painter NaN/Infinity guards completed quickly (${elapsedMs.toFixed(1)}ms)`);
  }

  // 2. Degenerate inputs across ui/level-up, lightning/zigzag, and melee/smear never hang
  {
    const frame = createFrame(120, 120, 0, 0);
    const painter = new Painter(frame);
    const r = new Rng(17);

    const zNaN = zigzag(r, 0, 0, Number.NaN, 10);
    assert.equal(zNaN.paths.length, 0, "zigzag ignores NaN endpoints without hanging");
    const zZero = zigzag(r, 5, 5, 5, 5);
    assert.equal(zZero.paths.length, 0, "zigzag ignores zero-length segment");

    smear(
      painter,
      { cx: 60, cy: 60, R: 20, sy: 0.7, k: 0.2, rot: 0, dir: 1, a0: Number.NaN },
      0.1,
      1.2,
      8,
      () => {}
    );

    const levelUpFx = createFx(PIXELFX_MODS["ui/level-up"], {
      x: 60,
      y: 80,
      seed: 9,
    });
    for (let i = 0; i < 45; i++) {
      levelUpFx.update(0.032);
      levelUpFx.draw(frame, "back");
      levelUpFx.draw(frame, "front");
    }
  }

  // 3. VfxManager isolates & evicts faulty live FX in both update() and drawLayer()
  {
    const mgr = new VfxManager(480, 270);
    const mockCtx = (makeMockCanvas() as { getContext: () => CanvasRenderingContext2D }).getContext();
    const okFx = mgr.spawnLive("pixtel/color-wave", { x: 100, y: 100, maxLife: 1.0 });
    assert.ok(okFx);

    // Push a live entry that throws inside draw() and another that throws inside update()
    mgr.livePool.push({
      modId: "faulty/draw-boom",
      fx: {
        meta: {},
        options: {},
        t: 0,
        update: () => {},
        draw: () => {
          throw new Error("Simulated draw crash");
        },
        stop: () => {},
        done: () => false,
      },
      x: 100,
      y: 100,
      angle: 0,
      flip: false,
      pivot: [0, 0],
      priority: 1,
      follow: null,
      offsetX: 0,
      offsetY: 0,
      durationScale: 1,
      age: 0,
      maxLife: 1,
    });

    mgr.drawLayer(mockCtx, 0, 0, "front");
    assert.equal(
      mgr.livePool.some((entry) => entry.modId === "faulty/draw-boom"),
      false,
      "Faulty draw live FX is evicted cleanly"
    );

    mgr.livePool.push({
      modId: "faulty/update-boom",
      fx: {
        meta: {},
        options: {},
        t: 0,
        update: () => {
          throw new Error("Simulated update crash");
        },
        draw: () => {},
        stop: () => {},
        done: () => false,
      },
      x: 100,
      y: 100,
      angle: 0,
      flip: false,
      pivot: [0, 0],
      priority: 1,
      follow: null,
      offsetX: 0,
      offsetY: 0,
      durationScale: 1,
      age: 0,
      maxLife: 1,
    });

    mgr.update(0.016);
    assert.equal(
      mgr.livePool.some((entry) => entry.modId === "faulty/update-boom"),
      false,
      "Faulty update live FX is evicted cleanly"
    );
    assert.equal(mgr.liveCount, 1, "Healthy live FX remains intact after evicting faulty sibling");
  }

  // 4. WebAudio ChiptuneSynth & BgmSequencer survive NaN/0 inputs and throwing AudioParams
  {
    const throwingAudioCtx = {
      state: "running" as AudioContextState,
      currentTime: 1,
      sampleRate: 22050,
      destination: { connect: () => {} },
      resume: async () => {},
      createGain: () => ({
        gain: {
          value: 0.4,
          setValueAtTime: () => {
            throw new Error("AudioParam setValueAtTime failure");
          },
          setTargetAtTime: () => {
            throw new Error("AudioParam setTargetAtTime failure");
          },
          exponentialRampToValueAtTime: () => {
            throw new Error("AudioParam expRamp failure");
          },
        },
        connect: () => ({ connect: () => {} }),
        disconnect: () => {},
      }),
      createOscillator: () => ({
        type: "square",
        frequency: {
          value: 440,
          setValueAtTime: () => {
            throw new Error("Oscillator setValueAtTime failure");
          },
          exponentialRampToValueAtTime: () => {},
        },
        connect: () => ({ connect: () => {} }),
        start: () => {},
        stop: () => {},
      }),
      createBiquadFilter: () => ({
        type: "bandpass",
        frequency: { value: 1800 },
        connect: () => ({ connect: () => {} }),
      }),
      createBuffer: (_ch: number, len: number, sr: number) => ({
        duration: len / sr,
        getChannelData: () => new Float32Array(len),
      }),
      createBufferSource: () => ({
        buffer: null,
        loop: false,
        playbackRate: { value: 1 },
        connect: () => ({ connect: () => {} }),
        start: () => {},
        stop: () => {},
      }),
    } as unknown as AudioContext;

    const sfxSynth = new ChiptuneSynth({
      storage: { getItem: () => null, setItem: () => {} },
      contextFactory: () => throwingAudioCtx,
    });
    sfxSynth.unlock();
    sfxSynth.playLevelUp();
    sfxSynth.playHiddenDrop();
    sfxSynth.playShoot(Number.NaN);
    sfxSynth.playReaction("fire", "quake", true);

    const bgmSeq = new BgmSequencer({
      storage: { getItem: () => null, setItem: () => {} },
      contextFactory: () => throwingAudioCtx,
    });
    bgmSeq.unlock();
    bgmSeq.setTrack("boss");
    bgmSeq.setTrack("meadow");
    bgmSeq.stop();
  }

  // 5. Boss + Minion double kill + Lv.6 -> Lv.7 Level Up + Frame error recovery
  {
    const game = new PixTelOpenWorldGame(
      makeMockCanvas() as unknown as HTMLCanvasElement,
      {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      }
    );
    game.startNewGame("prism_knight", false, "ResilienceHero", false);
    game.seenCutscenes.add("scene_boss_warden");
    game.discoveredMapIds.add("meadow");
    game.player.level = 6;
    game.player.xp = 689;
    game.player.xpNext = 690;
    game.fastTravelToMap("meadow");
    game.mapLoadingTimer = 0;
    assert.equal(game.currentMapId, "meadow", "Fast travel reaches meadow cleanly");
    const boss = game.spawner.enemies.find((e) => e.defId === "boss_xing_warden")!;
    assert.ok(boss, "Meadow boss exists");
    boss.bleachShield = 0;
    boss.element = "quake";
    boss.elementTime = 5;
    boss.reactionIcd = 0;
    boss.hp = 20;
    game.player.x = boss.x;
    game.player.y = boss.y + 12;
    game.triggerBossLock(boss);

    const archer = game.spawner.enemies.find(
      (e) => e.campId === "camp_meadow_boss" && e.defId === "thorn_archer"
    );
    if (archer) {
      archer.x = boss.x + 8;
      archer.y = boss.y + 4;
      archer.hp = 10;
    }

    const hitCtx = {
      player: game.player,
      world: game.world,
      spawner: game.spawner,
      vfx: game.vfx,
      colorSys: game.colorSys,
      inv: game.inv,
      quests: game.quests,
      itemEffects: game.itemEffects,
      projectiles: game.projectiles,
      turrets: game.turrets,
      hazards: game.hazards,
      safeZone: false,
      mapId: "meadow" as const,
      addShake: () => {},
      addHitstop: () => {},
      notify: () => {},
      onGainXp: (amt: number) => game.gainXp(amt),
      defeatedBossIds: game.defeatedBossIds,
      getBossLock: () => game.activeBossLock,
      onBossLockTrigger: (b: typeof boss) => game.triggerBossLock(b),
      onBossDefeated: () => {
        game.activeBossLock = null;
      },
      onPlayerDefeated: () => {},
      stats: game.stats,
    };
    game.combat.damageEnemy(hitCtx, boss, 9999, true, "crit-gold", "prism");
    assert.equal(
      game.spawner.enemies.some((e) => e.defId === "boss_xing_warden"),
      false,
      "Boss dies cleanly on reaction + level-up frame"
    );
    assert.equal(game.player.level, 7, "Player advances cleanly from Lv.6 to Lv.7");
    assert.equal(game.activeBossLock, null, "Boss lock is cleared after kill");

    for (let i = 0; i < 45; i++) {
      game.step(0.032);
    }

    // Verify NaN HP enemy cannot become an immortal ghost and recoverFromFrameError cleans NaN state
    const dummy = { ...boss, uid: 999999, hp: Number.NaN, x: Number.NaN, y: 100 };
    game.spawner.enemies.push(dummy);
    game.player.x = Number.NaN;
    game.player.hp = Number.NaN;
    game.recoverFromFrameError("update", new Error("Simulated NaN frame"));
    assert.ok(Number.isFinite(game.player.x) && Number.isFinite(game.player.y), "Player position restored cleanly");
    assert.ok(Number.isFinite(game.player.hp) && game.player.hp > 0, "Player HP restored cleanly");
    assert.equal(
      game.spawner.enemies.some((e) => e.uid === 999999),
      false,
      "NaN-corrupted enemy entity removed cleanly"
    );
    assert.ok(ITEMS.wpn_meadow_edge);
  }

  // 6. Async modal load recovery resets activeModal to null and emits contextual toast
  {
    let curModal: ModalId = "inventory";
    const toasts: Array<{ msg: string; tone: string }> = [];
    handleAsyncModalLoadFailure(
      "inventory",
      new TypeError("Failed to fetch dynamically imported module: https://pixtel.pages.dev/assets/InventoryModal-abc.js"),
      {
        setModal: (m) => {
          curModal = m;
        },
        toast: (msg, tone) => {
          toasts.push({ msg, tone });
        },
      }
    );
    assert.equal(curModal, null, "Chunk load failure resets activeModal to null instead of soft-locking");
    assert.equal(toasts[0]?.tone, "warn");
    assert.ok(toasts[0]?.msg.includes("F5"), "Chunk error advises page reload when needed");

    let curModal2: ModalId = "journal";
    const toasts2: string[] = [];
    handleAsyncModalLoadFailure("journal", new Error("Render crash"), {
      setModal: (m) => {
        curModal2 = m;
      },
      toast: (msg) => {
        toasts2.push(msg);
      },
    });
    assert.equal(curModal2, null, "Generic modal failure also resets activeModal cleanly");
    assert.equal(toasts2[0], "Không thể tải giao diện này. Vui lòng thử lại.");
  }

  results.push(
    "PASS · Crash Resilience: Painter NaN/Infinity Bounds, VfxManager Isolation, WebAudio Safety, Boss-Kill Lv.Up Recovery & Modal Unlock"
  );
}
