import assert from "node:assert/strict";
import {
  BOSS_ANIM_CLIPS,
  ENEMY_ANIM_CLIPS,
  HERO_ANIM_CLIPS,
  NPC_ANIM_CLIPS,
  type AnimClipSpec,
  type AnimFrameEvent,
  type BossAnimClipId,
  type EnemyAnimClipId,
  type HeroAnimClipId,
  type NpcAnimClipId,
} from "../src/graphics/animData";
import { AnimStateMachine } from "../src/graphics/animStateMachine";

function assertClipTableValid<T extends string>(
  table: Readonly<Record<T, AnimClipSpec<T>>>,
  expectedKeys: readonly T[],
  label: string
) {
  for (const key of expectedKeys) {
    const spec = table[key];
    assert.ok(spec, `${label} missing clip '${key}'`);
    assert.equal(spec.id, key, `${label}.${key} id must match key`);
    assert.ok(spec.frames >= 1, `${label}.${key} frames must be >= 1`);
    assert.ok(spec.fps > 0, `${label}.${key} fps must be > 0`);
    assert.ok(spec.speedScale > 0, `${label}.${key} speedScale must be > 0`);
    for (const ev of spec.events) {
      assert.ok(
        ev.frame >= 0 && ev.frame <= spec.frames,
        `${label}.${key} event '${ev.kind}' frame ${ev.frame} out of [0, ${spec.frames}]`
      );
    }
    if (spec.squashStretch) {
      assert.ok(spec.squashStretch.length >= 1, `${label}.${key} squashStretch non-empty`);
      for (const [sx, sy] of spec.squashStretch) {
        assert.ok(sx > 0 && sy > 0, `${label}.${key} squashStretch scales must be positive`);
      }
    }
  }
}

export function runG2AnimSuite(): string[] {
  const results: string[] = [];

  // 1. Validate declarative clip tables for Hero, NPC, Enemy & Boss
  const expectedHeroIds: readonly HeroAnimClipId[] = [
    "idle",
    "walk",
    "run",
    "sprint",
    "attack_1",
    "attack_2",
    "attack_3",
    "charge",
    "skill_e",
    "ult_q",
    "dash",
    "hurt",
    "downed",
    "revive",
    "sit_rest",
  ];
  const expectedNpcIds: readonly NpcAnimClipId[] = ["idle", "talk", "quest_alert"];
  const expectedEnemyIds: readonly EnemyAnimClipId[] = [
    "idle",
    "move",
    "windup",
    "attack",
    "counter_windup",
    "hurt",
    "death",
  ];
  const expectedBossIds: readonly BossAnimClipId[] = [
    ...expectedEnemyIds,
    "boss_intro",
    "phase_shift",
    "signature",
  ];

  assertClipTableValid(HERO_ANIM_CLIPS, expectedHeroIds, "HERO_ANIM_CLIPS");
  assertClipTableValid(NPC_ANIM_CLIPS, expectedNpcIds, "NPC_ANIM_CLIPS");
  assertClipTableValid(ENEMY_ANIM_CLIPS, expectedEnemyIds, "ENEMY_ANIM_CLIPS");
  assertClipTableValid(BOSS_ANIM_CLIPS, expectedBossIds, "BOSS_ANIM_CLIPS");
  assert.equal(ENEMY_ANIM_CLIPS.attack.frames, 2, "Enemy attack clip uses 2f Ant+Act");
  assert.equal(BOSS_ANIM_CLIPS.attack.frames, 2, "Boss attack clip uses 2f Ant+Act");

  const heroEventKinds = new Set(
    Object.values(HERO_ANIM_CLIPS).flatMap((clip) => clip.events.map((ev) => ev.kind))
  );
  for (const kind of [
    "onHitFrame",
    "onVfxFrame",
    "onFootstep",
    "onAfterimage",
    "onAudioCue",
    "onIFrameEnd",
  ] as const) {
    assert.ok(heroEventKinds.has(kind), `HERO_ANIM_CLIPS covers event kind '${kind}'`);
  }
  results.push(
    "PASS · Declarative Animation Data (15 Hero, 3 NPC, 7 Enemy incl. 2f attack, 10 Boss clips)"
  );

  // 2. Loop & non-loop progression, phase transitions, squashStretch & 0-GC snapshot reuse
  {
    const walkFsm = new AnimStateMachine(HERO_ANIM_CLIPS, "walk");
    const firstSnapRef = walkFsm.getSnapshot();
    const walkSteps: string[] = [];
    // walk = 4 frames @ 8 FPS -> 0.5s per loop; step 1.25s = 2.5 loops (5 footsteps: f1, f3, f1, f3, f1)
    for (let i = 0; i < 75; i++) {
      const snap = walkFsm.step(1 / 60, (ev) => {
        if (ev.kind === "onFootstep") walkSteps.push(ev.tag ?? "step");
      });
      assert.equal(snap, firstSnapRef, "step(dt) reuses the pre-allocated snapshot object (0 GC)");
      assert.equal(snap.phase, "loop");
      assert.equal(snap.completed, false);
    }
    assert.equal(walkFsm.loopCount, 2, "1.25s on 0.5s walk clip completes 2 full loops");
    assert.deepEqual(
      walkSteps,
      ["footstep_l", "footstep_r", "footstep_l", "footstep_r", "footstep_l"],
      "Looping walk fires onFootstep deterministically at f1 and f3 across wraps"
    );

    // Enemy 2f Ant+Act attack clip phases
    const enemyFsm = new AnimStateMachine(ENEMY_ANIM_CLIPS, "idle");
    assert.equal(enemyFsm.request("attack"), true);
    assert.equal(enemyFsm.frameIndex, 0);
    assert.equal(enemyFsm.phase, "anticipation");
    // Step inside frame 0 (anticipation) -> fires danger_glint once
    enemyFsm.step(0.05);
    assert.equal(enemyFsm.frameIndex, 0);
    assert.equal(enemyFsm.phase, "anticipation");
    assert.equal(enemyFsm.firedEventCount, 1, "attack frame 0 fires danger_glint");
    // Step into frame 1 (active, 2f @ 5.5 FPS -> 1 frame ≈ 0.1818s)
    enemyFsm.step(0.14);
    assert.equal(enemyFsm.frameIndex, 1);
    assert.equal(enemyFsm.phase, "active");
    assert.equal(enemyFsm.firedEventCount, 2, "attack frame 1 fires smear + onHitFrame");
    enemyFsm.step(0.5);
    assert.equal(enemyFsm.completed, true);
    assert.equal(enemyFsm.frameIndex, 1);
    assert.equal(enemyFsm.normalizedTime, 1);
    assert.equal(enemyFsm.phase, "active");

    // Non-loop squashStretch ends cleanly at [1, 1]
    const atkFsm = new AnimStateMachine(HERO_ANIM_CLIPS, "attack_1");
    assert.ok(atkFsm.squashX > 1 && atkFsm.squashY < 1, "Anticipation squashes horizontally");
    atkFsm.step(1.0);
    assert.equal(atkFsm.completed, true);
    assert.equal(atkFsm.squashX, 1);
    assert.equal(atkFsm.squashY, 1);
    assert.equal(atkFsm.phase, "recovery");
  }
  results.push("PASS · Loop & Non-Loop Playback, 2f Ant+Act Phases, Squash/Stretch & 0-GC Snapshot");

  // 3. Exact single-fire onHitFrame & multi-frame / multi-loop dt invariance
  {
    const dts = [1 / 240, 1 / 60, 1 / 18, 0.25, 2.0];
    for (const dt of dts) {
      const fsm = new AnimStateMachine(HERO_ANIM_CLIPS, "attack_1");
      let hitCount = 0;
      let vfxCount = 0;
      let audioCount = 0;
      let elapsed = 0;
      while (elapsed < 1.0) {
        fsm.step(dt, (ev) => {
          if (ev.kind === "onHitFrame") hitCount++;
          if (ev.kind === "onVfxFrame") vfxCount++;
          if (ev.kind === "onAudioCue") audioCount++;
        });
        elapsed += dt;
      }
      assert.equal(hitCount, 1, `onHitFrame fired once for dt=${dt}`);
      assert.equal(vfxCount, 1, `onVfxFrame fired once for dt=${dt}`);
      assert.equal(audioCount, 1, `onAudioCue fired once for dt=${dt}`);
    }

    // Dash afterimages + onIFrameEnd under fine vs single large step
    for (const dt of [1 / 120, 0.5]) {
      const dashFsm = new AnimStateMachine(HERO_ANIM_CLIPS, "dash");
      const order: string[] = [];
      for (let t = 0; t < 0.5; t += dt) {
        dashFsm.step(dt, (ev) => {
          if (ev.kind === "onAfterimage" || ev.kind === "onIFrameEnd") {
            order.push(ev.tag ?? ev.kind);
          }
        });
      }
      assert.deepEqual(
        order,
        ["dash_ghost_1", "dash_ghost_2", "dash_ghost_3", "dash_iframe_end"],
        `Dash events preserve exact order at dt=${dt}`
      );
    }

    // Frame-0 event in a looping clip fires exactly once per full loop even with single-period dt or sub-steps
    const zeroEventClip = {
      pulse: {
        id: "pulse",
        frames: 4,
        fps: 8,
        loop: true,
        speedScale: 1,
        cancelableFromFrame: 0,
        events: [
          { frame: 0, kind: "onAudioCue" as const, tag: "start" },
          { frame: 2, kind: "onHitFrame" as const, tag: "mid" },
        ],
      },
    };
    const exactPeriodFsm = new AnimStateMachine(zeroEventClip, "pulse");
    let zeroHits = 0;
    let midHits = 0;
    exactPeriodFsm.step(0.5, (ev) => {
      if (ev.tag === "start") zeroHits++;
      if (ev.tag === "mid") midHits++;
    });
    assert.equal(zeroHits, 1, "Single full-loop dt fires frame-0 event exactly once");
    assert.equal(midHits, 1, "Single full-loop dt fires mid-frame event exactly once");

    const bigLoopFsm = new AnimStateMachine(zeroEventClip, "pulse");
    let bigZeroHits = 0;
    let bigMidHits = 0;
    bigLoopFsm.step(1.5, (ev) => {
      if (ev.tag === "start") bigZeroHits++;
      if (ev.tag === "mid") bigMidHits++;
    });
    assert.equal(bigLoopFsm.loopCount, 3);
    assert.equal(bigZeroHits, 3, "3x loop jump fires frame-0 event exactly 3 times");
    assert.equal(bigMidHits, 3, "3x loop jump fires mid-frame event exactly 3 times");
  }
  results.push("PASS · Frame Events Fire Exactly Once Across Micro-Steps, Large dt & Loop Wraps");

  // 4. Priority, cancelableFromFrame & interrupt rules (walk/combo/hurt/downed/revive/boss)
  {
    const fsm = new AnimStateMachine(HERO_ANIM_CLIPS, "idle");
    assert.equal(fsm.request("walk"), true);
    assert.equal(fsm.request("walk"), false, "Re-requesting active loop does not reset it");

    // Walk -> attack_1
    assert.equal(fsm.request("attack_1"), true);
    fsm.step(0.06); // ~frame 1.08 (< cancelableFromFrame 3)
    assert.equal(fsm.request("walk"), false, "walk cannot cancel attack_1 before cancelableFromFrame");
    assert.equal(fsm.request("idle"), false, "idle cannot cancel attack_1 before cancelableFromFrame");
    assert.equal(fsm.request("attack_2"), false, "attack_2 cannot skip attack_1 before cancel window");
    assert.equal(fsm.currentClipId, "attack_1");

    // Advance past cancelableFromFrame (frame 3 @ 18 FPS = 0.1667s; already at 0.06s)
    fsm.step(0.12); // frame ~3.24 >= 3
    assert.equal(fsm.request("walk"), true, "walk can cancel attack_1 from cancelableFromFrame");
    assert.equal(fsm.currentClipId, "walk");

    // hurt interrupts attack_1 even before cancelableFromFrame
    assert.equal(fsm.request("attack_1"), true);
    fsm.step(0.03);
    assert.equal(fsm.request("hurt"), true, "hurt interrupts attack_1 before cancelableFromFrame");
    assert.equal(fsm.currentClipId, "hurt");
    fsm.step(0.02);
    assert.equal(fsm.request("walk"), false, "walk cannot cancel hurt before cancelableFromFrame");

    // ult_q super-armor resists hurt, yields to downed
    assert.equal(fsm.request("ult_q", { force: true }), true);
    fsm.step(0.05);
    assert.equal(fsm.request("hurt"), false, "hurt cannot interrupt ult_q super-armor");
    assert.equal(fsm.request("downed"), true, "downed overrides ult_q");

    // downed holds terminal pose until revive
    fsm.step(1.0);
    assert.equal(fsm.completed, true);
    assert.equal(fsm.request("walk"), false, "walk cannot exit completed downed");
    assert.equal(fsm.request("hurt"), false, "hurt cannot exit completed downed");
    assert.equal(fsm.request("attack_1"), false, "attack cannot exit completed downed");
    assert.equal(fsm.request("revive"), true, "revive exits downed");
    fsm.step(0.2);
    assert.equal(fsm.request("walk"), false, "walk cannot interrupt active revive");
    let reviveIframeEnded = false;
    fsm.step(0.5, (ev) => {
      if (ev.kind === "onIFrameEnd") reviveIframeEnded = true;
    });
    assert.equal(reviveIframeEnded, true, "revive emits onIFrameEnd on completion");
    assert.equal(fsm.completed, true);
    assert.equal(fsm.request("idle"), true, "idle resumes once revive finishes");

    // Boss phase_shift super-armor & terminal death
    const bossFsm = new AnimStateMachine(BOSS_ANIM_CLIPS, "idle");
    assert.equal(bossFsm.request("phase_shift"), true);
    bossFsm.step(0.1);
    assert.equal(bossFsm.request("hurt"), false, "hurt cannot interrupt boss phase_shift");
    assert.equal(bossFsm.request("death"), true, "death interrupts phase_shift");
    bossFsm.step(2.0);
    assert.equal(bossFsm.completed, true);
    assert.equal(bossFsm.request("move"), false, "death remains locked after completion");
    assert.equal(bossFsm.forceState("idle"), true, "forceState resets terminal clip");
  }
  results.push("PASS · Priority Matrix, Cancel Windows, Super-Armor & Downed/Revive/Death Locks");

  // 5. Co-op Visual Target Micro-Freeze (freezes target FSM without freezing global simulation)
  {
    const targetFsm = new AnimStateMachine(ENEMY_ANIM_CLIPS, "attack");
    const globalAttackerFsm = new AnimStateMachine(HERO_ANIM_CLIPS, "attack_1");

    let targetHitCount = 0;
    let heroHitCount = 0;
    const onTargetEv = (ev: AnimFrameEvent) => {
      if (ev.kind === "onHitFrame") targetHitCount++;
    };
    const onHeroEv = (ev: AnimFrameEvent) => {
      if (ev.kind === "onHitFrame") heroHitCount++;
    };

    // Freeze target for 80ms while advancing global dt
    targetFsm.applyTargetMicroFreeze(80);
    for (let i = 0; i < 4; i++) {
      const tSnap = targetFsm.step(0.02, onTargetEv); // 4 * 20ms = 80ms total
      globalAttackerFsm.step(0.02, onHeroEv);
      assert.equal(tSnap.frozen, true, `Target stays frozen during 80ms window (step ${i + 1})`);
      assert.equal(tSnap.frameIndex, 0);
      assert.equal(tSnap.normalizedTime, 0);
      assert.equal(targetHitCount, 0);
    }
    // Global simulation progressed normally and fired Hero's onHitFrame (~78ms into attack_1)
    assert.equal(heroHitCount, 1, "Global simulation advances unblocked during target micro-freeze");

    // Advance past target attack frame 1 (1 / 5.5 ≈ 0.1818s)
    const afterFreeze = targetFsm.step(0.2, onTargetEv);
    assert.equal(afterFreeze.frozen, false);
    assert.equal(afterFreeze.frameIndex, 1);
    assert.equal(targetHitCount, 1, "Target resumes cleanly and fires onHitFrame once after unfreezing");

    // Partial freeze spillover inside a single dt (50ms freeze inside 100ms step -> 50ms animation advance)
    const spillFsm = new AnimStateMachine(HERO_ANIM_CLIPS, "walk");
    spillFsm.applyTargetMicroFreeze(50);
    spillFsm.step(0.1); // 0.05s freeze consumed, 0.05s advances 8 FPS walk = 0.4 frames
    assert.equal(spillFsm.frozen, false);
    assert.ok(Math.abs(spillFsm.frameCursor - 0.4) < 1e-9);
  }
  results.push("PASS · Co-op Target Micro-Freeze (Local Freeze Without Pausing Global Simulation)");

  // 6. Edge-case dt safety, zero-rate guards & callback re-entrancy
  {
    const fsm = new AnimStateMachine(HERO_ANIM_CLIPS, "attack_1");
    for (const badDt of [0, -0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const snap = fsm.step(badDt);
      assert.equal(snap.frameIndex, 0);
      assert.equal(snap.normalizedTime, 0);
      assert.equal(snap.firedEventCount, 0);
      assert.ok(Number.isFinite(snap.squashX) && Number.isFinite(snap.squashY));
    }

    // Pathological huge dt on looping & non-looping clips
    const nonLoopHuge = new AnimStateMachine(HERO_ANIM_CLIPS, "attack_3");
    let hugeHits = 0;
    const hugeSnap = nonLoopHuge.step(1e6, (ev) => {
      if (ev.kind === "onHitFrame") hugeHits++;
    });
    assert.equal(hugeHits, 1);
    assert.equal(hugeSnap.completed, true);
    assert.equal(hugeSnap.frameIndex, HERO_ANIM_CLIPS.attack_3.frames - 1);
    assert.equal(hugeSnap.normalizedTime, 1);

    const loopHuge = new AnimStateMachine(HERO_ANIM_CLIPS, "walk");
    const loopSnap = loopHuge.step(1e7);
    assert.ok(loopSnap.frameIndex >= 0 && loopSnap.frameIndex < HERO_ANIM_CLIPS.walk.frames);
    assert.ok(loopSnap.normalizedTime >= 0 && loopSnap.normalizedTime <= 1);

    // Zero-fps custom clip guard
    const staticClips = {
      frozen_pose: {
        id: "frozen_pose",
        frames: 1,
        fps: 0,
        loop: false,
        speedScale: 1,
        cancelableFromFrame: 0,
        events: [],
      },
    };
    const staticFsm = new AnimStateMachine(staticClips, "frozen_pose");
    const staticSnap = staticFsm.step(0.5);
    assert.equal(staticSnap.frameIndex, 0);
    assert.equal(staticSnap.normalizedTime, 0);
    assert.equal(staticSnap.phase, "active");

    // Re-entrant transition inside event callback aborts remaining events of old clip
    const reentrantFsm = new AnimStateMachine(HERO_ANIM_CLIPS, "attack_1");
    const seen: string[] = [];
    reentrantFsm.step(1.0, (ev) => {
      seen.push(ev.kind);
      if (ev.kind === "onVfxFrame") {
        reentrantFsm.request("hurt");
      }
    });
    assert.deepEqual(
      seen,
      ["onAudioCue", "onVfxFrame"],
      "Re-entrant state switch inside onEvent stops remaining events from superseded clip"
    );
    assert.equal(reentrantFsm.currentClipId, "hurt");
  }
  results.push("PASS · Edge-Case dt Guards (0, Negative, NaN, Infinity, Huge dt, Re-entrancy)");

  return results;
}
