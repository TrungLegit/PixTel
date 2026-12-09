import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createFrame, clearFrame, createFx } from "../src/vfx/pixelfx/core/index.js";

import * as refractLanceMod from "../src/vfx/pixelfx/fx/pixtel/b1_item_refract_lance.js";
import * as tempestAstrolabeMod from "../src/vfx/pixelfx/fx/pixtel/b1_item_tempest_astrolabe.js";
import * as chronoDisruptorMod from "../src/vfx/pixelfx/fx/pixtel/b1_item_chrono_disruptor.js";
import * as crimsonWardMod from "../src/vfx/pixelfx/fx/pixtel/b1_item_crimson_ward.js";
import * as chronoArbiterMod from "../src/vfx/pixelfx/fx/pixtel/b1_mob_chrono_arbiter.js";
import * as amberCrucibleMod from "../src/vfx/pixelfx/fx/pixtel/b1_mob_amber_crucible.js";
import * as zephyrMothMod from "../src/vfx/pixelfx/fx/pixtel/b1_mob_zephyr_moth.js";
import * as prismArachnidMod from "../src/vfx/pixelfx/fx/pixtel/b1_mob_prism_arachnid.js";
import * as emberNovaMod from "../src/vfx/pixelfx/fx/pixtel/ember-nova.js";
import * as chromaVortexMod from "../src/vfx/pixelfx/fx/pixtel/chroma-vortex.js";
import * as sonicWaveMod from "../src/vfx/pixelfx/fx/pixtel/sonic-wave.js";
import * as prismStormMod from "../src/vfx/pixelfx/fx/pixtel/prism-storm.js";
import * as leafStormMod from "../src/vfx/pixelfx/fx/pixtel/leaf-storm.js";

interface FxModule {
  meta: {
    name: string;
    size: [number, number];
    origin: [number, number];
    duration: number;
    loop: boolean;
    fps?: number;
    options?: Record<string, unknown>;
  };
  create?: (...args: unknown[]) => unknown;
  draw?: (...args: unknown[]) => unknown;
}

interface FrameCounts {
  colorPx: number;
  lightPx: number;
  checksum: number;
}

function measureFrame(frame: { color: Uint32Array; light: Uint32Array }): FrameCounts {
  let colorPx = 0;
  let lightPx = 0;
  let checksum = 0;
  for (let i = 0; i < frame.color.length; i++) {
    const c = frame.color[i]!;
    const l = frame.light[i]!;
    if (c !== 0) {
      colorPx++;
      checksum = (checksum * 31 + (c ^ i)) >>> 0;
    }
    if (l !== 0) {
      lightPx++;
      checksum = (checksum * 31 + (l ^ (i << 1))) >>> 0;
    }
  }
  return { colorPx, lightPx, checksum };
}

function simulateFx(mod: FxModule, extraOpts: Record<string, unknown> = {}) {
  const [w, h] = mod.meta.size;
  const [ox, oy] = mod.meta.origin;
  const fps = mod.meta.fps ?? 24;
  const dt = 1 / fps;
  const n = Math.round(mod.meta.duration * fps) + (mod.meta.loop ? 0 : 1);
  const frame = createFrame(w, h, 0, 0) as { color: Uint32Array; light: Uint32Array };
  const inst = createFx(mod, { x: ox, y: oy, seed: (mod.meta.options?.seed as number | undefined) ?? 17, ...extraOpts }) as {
    draw: (f: unknown) => void;
    update: (step: number) => void;
  };

  let peakColor = 0;
  let peakLight = 0;
  let midChecksum = 0;
  let firstChecksum = 0;
  let endCounts: FrameCounts = { colorPx: 0, lightPx: 0, checksum: 0 };
  const midIdx = Math.floor(n * 0.35);

  for (let i = 0; i < n; i++) {
    clearFrame(frame);
    inst.draw(frame);
    const counts = measureFrame(frame);
    if (counts.colorPx > peakColor) peakColor = counts.colorPx;
    if (counts.lightPx > peakLight) peakLight = counts.lightPx;
    if (i === 0) firstChecksum = counts.checksum;
    if (i === midIdx) midChecksum = counts.checksum;
    if (i === n - 1) endCounts = counts;
    if (i < n - 1) inst.update(dt);
  }
  return { peakColor, peakLight, firstChecksum, midChecksum, endCounts };
}

export function runNonCircularVfxTests(): string {
  const specs: Array<{ id: string; mod: FxModule; modes?: string[] }> = [
    { id: "b1_item_refract_lance", mod: refractLanceMod as unknown as FxModule },
    { id: "b1_item_tempest_astrolabe", mod: tempestAstrolabeMod as unknown as FxModule },
    { id: "b1_item_chrono_disruptor", mod: chronoDisruptorMod as unknown as FxModule },
    { id: "b1_item_crimson_ward", mod: crimsonWardMod as unknown as FxModule },
    { id: "b1_mob_chrono_arbiter", mod: chronoArbiterMod as unknown as FxModule, modes: ["shear", "guillotine", "implosion"] },
    { id: "b1_mob_amber_crucible", mod: amberCrucibleMod as unknown as FxModule, modes: ["overpressure", "slag_cone"] },
    { id: "b1_mob_zephyr_moth", mod: zephyrMothMod as unknown as FxModule, modes: ["vortex", "crescent", "gust"] },
    { id: "b1_mob_prism_arachnid", mod: prismArachnidMod as unknown as FxModule, modes: ["web", "pulse", "fang"] },
    { id: "ember-nova", mod: emberNovaMod as unknown as FxModule },
    { id: "chroma-vortex", mod: chromaVortexMod as unknown as FxModule },
    { id: "sonic-wave", mod: sonicWaveMod as unknown as FxModule },
    { id: "prism-storm", mod: prismStormMod as unknown as FxModule },
    { id: "leaf-storm", mod: leafStormMod as unknown as FxModule },
  ];

  // 1. Source-level non-circular guarantee: ZERO p.ring() or p.glowRing() calls in all 13 modules!
  for (const s of specs) {
    const src = fs.readFileSync(path.resolve(`src/vfx/pixelfx/fx/pixtel/${s.id}.js`), "utf8");
    assert.equal(/\bp\.(?:ring|glowRing)\s*\(/.test(src), false, `pixtel/${s.id} must not use p.ring() or p.glowRing()`);
    assert.equal(/\bMath\.random\s*\(/.test(src), false, `pixtel/${s.id} must remain strictly deterministic (no Math.random)`);
  }

  // 2. Runtime rendering, dual-buffer richness, clean end-frame, and determinism across every module & mode
  for (const s of specs) {
    const modeList = s.modes ?? [undefined];
    for (const mode of modeList) {
      const opts = mode ? { mode } : {};
      const runA = simulateFx(s.mod, opts);
      const runB = simulateFx(s.mod, opts);
      const label = mode ? `pixtel/${s.id} (${mode})` : `pixtel/${s.id}`;

      assert.ok(runA.peakColor >= 60, `${label} renders rich color silhouette (peakColor=${runA.peakColor})`);
      assert.ok(runA.peakLight >= 60, `${label} renders additive light buffer glow (peakLight=${runA.peakLight})`);
      assert.equal(runA.midChecksum, runB.midChecksum, `${label} renders deterministically across identical seeds`);
      assert.equal(runA.firstChecksum, runB.firstChecksum, `${label} initial frame is deterministic`);

      if (!s.mod.meta.loop) {
        assert.equal(
          runA.endCounts.colorPx,
          0,
          `${label} one-shot ends with zero color pixels at t=duration (got ${runA.endCounts.colorPx})`
        );
        assert.equal(
          runA.endCounts.lightPx,
          0,
          `${label} one-shot ends with zero light pixels at t=duration (got ${runA.endCounts.lightPx})`
        );
      } else {
        // Seamless loop verification: t=0 matches t=duration exactly!
        const [w, h] = s.mod.meta.size;
        const [ox, oy] = s.mod.meta.origin;
        const f0 = createFrame(w, h, 0, 0) as { color: Uint32Array; light: Uint32Array };
        const f1 = createFrame(w, h, 0, 0) as { color: Uint32Array; light: Uint32Array };
        const loopInst = createFx(s.mod, { x: ox, y: oy, seed: (s.mod.meta.options?.seed as number | undefined) ?? 7 }) as {
          draw: (f: unknown) => void;
          update: (step: number) => void;
        };
        loopInst.draw(f0);
        const c0 = measureFrame(f0);
        loopInst.update(s.mod.meta.duration);
        loopInst.draw(f1);
        const c1 = measureFrame(f1);
        assert.equal(c0.checksum, c1.checksum, `${label} loop wraps seamlessly between t=0 and t=duration`);
      }
    }
  }

  return "PASS · Suite 58: v4.5.3 Non-Circular PixelFX VFX Overhaul (13 Modules · Zero Rings · All Alternate Modes · Dual-Buffer Determinism & Clean Loop/End)";
}
