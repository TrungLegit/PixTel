import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  BGM_TRACKS,
  BgmSequencer,
  isPreGameBgmTrack,
} from "../src/audio/bgmSequencer";

export function runEpicBgmTests(): string {
  // 1. Epic 64-step 6-layer composition verification for Title (login) & Hero Select (create)
  for (const id of ["login", "create"] as const) {
    const tr = BGM_TRACKS[id];
    assert.ok(tr, `BGM_TRACKS.${id} exists`);
    assert.ok(tr.bpm >= 120, `BGM_TRACKS.${id} has energetic epic tempo (${tr.bpm} BPM)`);
    assert.equal(tr.leadNotes.length, 64, `BGM_TRACKS.${id} has full 64-step multi-section melody`);
    assert.equal(tr.harmonyNotes?.length, 64, `BGM_TRACKS.${id} has 64-step orchestral harmony`);
    assert.equal(tr.arpNotes?.length, 64, `BGM_TRACKS.${id} has 64-step fantasy arpeggio layer`);
    assert.equal(tr.bassNotes.length, 64, `BGM_TRACKS.${id} has 64-step driving bassline`);
    assert.equal(tr.padChords?.length, 64, `BGM_TRACKS.${id} has 64-step chord pad sequence`);
    assert.equal(tr.percPattern?.length, 64, `BGM_TRACKS.${id} has 64-step war-drum percussion`);
    assert.ok((tr.detuneLeadCents ?? 0) > 0, `BGM_TRACKS.${id} uses layered detuned lead ensemble`);
    assert.ok((tr.cutoffHz ?? 0) >= 3500, `BGM_TRACKS.${id} configures warm tone filter cutoff`);
  }

  // 2. Pre-game track classifier
  assert.equal(isPreGameBgmTrack("login"), true);
  assert.equal(isPreGameBgmTrack("create"), true);
  assert.equal(isPreGameBgmTrack("town"), false);
  assert.equal(isPreGameBgmTrack("boss"), false);
  assert.equal(isPreGameBgmTrack(null), false);

  // 3. Multi-layer synthesis & percussion test on rich mock AudioContext
  let oscCount = 0;
  let noiseBurstCount = 0;
  let filterCount = 0;
  const mockParam = () => ({
    value: 0,
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
    cancelScheduledValues() {},
  });
  const mockCtx = {
    state: "running",
    currentTime: 0,
    sampleRate: 22050,
    destination: {},
    createGain: () => ({ gain: mockParam(), connect() {}, disconnect() {} }),
    createDynamicsCompressor: () => ({
      threshold: mockParam(),
      knee: mockParam(),
      ratio: mockParam(),
      attack: mockParam(),
      release: mockParam(),
      connect() {},
    }),
    createBiquadFilter: () => {
      filterCount++;
      return { type: "lowpass", frequency: mockParam(), Q: mockParam(), connect() {} };
    },
    createOscillator: () => {
      oscCount++;
      return {
        type: "sine",
        frequency: mockParam(),
        detune: mockParam(),
        connect() {},
        start() {},
        stop() {},
      };
    },
    createBuffer: (_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    }),
    createBufferSource: () => {
      noiseBurstCount++;
      return { buffer: null, connect() {}, start() {}, stop() {} };
    },
  } as unknown as AudioContext;

  const seq = new BgmSequencer({
    storage: { getItem: () => null, setItem: () => {} },
    contextFactory: () => mockCtx,
  });
  seq.unlock();
  seq.setTrack("login");
  // Step 0 of login plays: 2 detuned lead + 1 harmony + 1 arp + 1 bass + 3 pad chord notes = 8 oscillators + 1 cymbal noise burst
  assert.ok(oscCount >= 7, `Epic login step 0 synthesizes rich multi-voice stack (got ${oscCount} oscillators)`);
  assert.ok(noiseBurstCount >= 1, `Epic login step 0 triggers cymbal/percussion noise (got ${noiseBurstCount})`);
  assert.ok(filterCount >= 1, `BgmSequencer routes through warm lowpass filter (got ${filterCount})`);

  const prevOsc = oscCount;
  seq.setTrack("create");
  assert.equal(seq.getCurrentTrack(), "create");
  assert.ok(oscCount > prevOsc, "Switching to epic Hero Select anthem immediately plays multi-layer notes");
  seq.stop();

  // 4. Regression guard: game._loop must NOT kill pre-game BGM while !this.running
  const gameSrc = fs.readFileSync(path.resolve("src/game.ts"), "utf8");
  assert.ok(
    gameSrc.includes("isPreGameBgmTrack"),
    "game.ts preserves pre-game login/create BGM while !this.running"
  );
  assert.ok(
    gameSrc.includes('this.activeModal === "class_select"'),
    "game.ts plays epic Hero Select anthem when Town Class Switch Altar is open"
  );

  // 5. All pre-game & character-select screens start and unlock epic BGM
  const loginSrc = fs.readFileSync(path.resolve("src/ui/LoginScreen.ts"), "utf8");
  const homeSrc = fs.readFileSync(path.resolve("src/ui/HomeScreen.ts"), "utf8");
  const classSrc = fs.readFileSync(path.resolve("src/ui/ClassSelect.ts"), "utf8");
  const html = fs.readFileSync(path.resolve("index.html"), "utf8");

  assert.ok(loginSrc.includes('bgm.setTrack("login")') && loginSrc.includes("bgm.unlock()"), "LoginScreen starts & unlocks epic login BGM");
  assert.ok(homeSrc.includes('bgm.setTrack("login")') && homeSrc.includes("bgm.unlock()"), "HomeScreen starts & unlocks epic login BGM");
  assert.ok(classSrc.includes('bgm.setTrack("create")') && classSrc.includes("bgm.unlock()"), "ClassSelect starts & unlocks epic create BGM");
  assert.ok(html.includes('id="btn-create-audio"'), "Character Select includes #btn-create-audio toggle button");

  return "PASS · Suite 52: v4.4.6 Epic 6-Layer Orchestral Title & Hero-Select BGM, Global Auto-Unlock & Pre-Game Loop Protection";
}
