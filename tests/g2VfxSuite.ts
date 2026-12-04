import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  GFX_STORAGE_KEY,
  createGfxSettingsManager,
  type StorageLike,
} from "../src/data/gfxSettings";
import { ALL_ELEMENTS } from "../src/data/elements";
import {
  VFX_CUES,
  VFX_QUALITY_BUDGETS,
  getEffectiveVfxBudget,
  getElementVfxCue,
  getLootBeamCue,
  getChestOpenCue,
} from "../src/data/vfxCues";
import type { Rarity } from "../src/data/types";
import { JuiceController } from "../src/vfx/juiceController";
import { VfxManager } from "../src/vfx/vfxManager";
import { vnCanvasFont } from "../src/vfx/vnCanvasFont";
import { rasterText, textWidth } from "../src/vfx/pixelfx/core/font.js";
import { clearFrame, createFrame, createFx } from "../src/vfx/pixelfx/core/index.js";
import * as bossTelegraphMod from "../src/vfx/pixelfx/fx/pixtel/boss-telegraph.js";

interface SpyMetrics {
  saveCalls: number;
  restoreCalls: number;
  lighterDraws: number;
  colorDraws: number;
  fillRects: Array<{ x: number; y: number; w: number; h: number; fillStyle: string }>;
}

function makeMockCanvas(metrics?: SpyMetrics) {
  return {
    width: 480,
    height: 270,
    addEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 270 }),
    getContext: () => {
      const ctx = {
        fillStyle: "",
        strokeStyle: "",
        globalAlpha: 1,
        globalCompositeOperation: "source-over",
        imageSmoothingEnabled: false,
        lineWidth: 1,
        font: "",
        fillRect: (x: number, y: number, w: number, h: number) => {
          metrics?.fillRects.push({ x, y, w, h, fillStyle: String(ctx.fillStyle) });
        },
        clearRect: () => {},
        strokeRect: () => {},
        beginPath: () => {},
        arc: () => {},
        fill: () => {},
        stroke: () => {},
        moveTo: () => {},
        lineTo: () => {},
        closePath: () => {},
        save: () => {
          if (metrics) metrics.saveCalls++;
        },
        restore: () => {
          if (metrics) metrics.restoreCalls++;
        },
        translate: () => {},
        scale: () => {},
        rotate: () => {},
        drawImage: () => {
          if (!metrics) return;
          if (ctx.globalCompositeOperation === "lighter") metrics.lighterDraws++;
          else metrics.colorDraws++;
        },
        fillText: () => {},
        createImageData: (w: number, h: number) => ({
          data: new Uint8ClampedArray(w * h * 4),
        }),
        getImageData: (_x: number, _y: number, w: number, h: number) => ({
          data: new Uint8ClampedArray(w * h * 4),
        }),
        putImageData: () => {},
      };
      return ctx;
    },
  };
}

function ensureHeadlessGlobals() {
  const g = globalThis as unknown as {
    performance?: { now: () => number };
    localStorage?: StorageLike;
    window?: Record<string, unknown>;
    document?: Record<string, unknown>;
  };

  g.performance ??= { now: () => Date.now() };
  if (!g.localStorage) {
    const store = new Map<string, string>();
    g.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };
  }
  g.window ??= {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    location: { href: "http://127.0.0.1:5173/" },
    addEventListener: () => {},
  };
  g.document ??= {
    createElement: () => makeMockCanvas(),
  };
}

function makeMemoryStorage(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

export function runG2VfxSuite(): string[] {
  ensureHeadlessGlobals();
  const results: string[] = [];

  // =========================================================================
  // 1. 4 QUALITY TIERS, LOCALSTORAGE PERSISTENCE & PREFERS-REDUCED-MOTION
  // =========================================================================
  {
    assert.equal(VFX_QUALITY_BUDGETS.high.maxLiveFx, 26);
    assert.equal(VFX_QUALITY_BUDGETS.medium.maxLiveFx, 16);
    assert.equal(VFX_QUALITY_BUDGETS.low.maxLiveFx, 8);
    assert.equal(VFX_QUALITY_BUDGETS.off.maxLiveFx, 4);
    assert.equal(VFX_QUALITY_BUDGETS.high.maxTelegraphs, 24);
    assert.equal(VFX_QUALITY_BUDGETS.off.maxTelegraphs, 24);
    assert.equal(VFX_QUALITY_BUDGETS.high.enableLighterPass, true);
    assert.equal(VFX_QUALITY_BUDGETS.medium.enableLighterPass, true);
    assert.equal(VFX_QUALITY_BUDGETS.low.enableLighterPass, false);
    assert.equal(VFX_QUALITY_BUDGETS.off.enableLighterPass, false);

    const storage = makeMemoryStorage();
    let osReduceMotion = true;
    const matchListeners = new Set<(ev: { matches: boolean }) => void>();
    const mockMatchMedia = (_q: string) => ({
      matches: osReduceMotion,
      addEventListener: (_t: "change", cb: (ev: { matches: boolean }) => void) => matchListeners.add(cb),
      removeEventListener: (_t: "change", cb: (ev: { matches: boolean }) => void) => matchListeners.delete(cb),
    });

    const mgr = createGfxSettingsManager({
      storage,
      matchMedia: mockMatchMedia,
      defaultQuality: "high",
    });

    // OS prefers-reduced-motion automatically activates reducedMotion
    assert.equal(mgr.get().reducedMotion, true, "Auto-detects OS prefers-reduced-motion: reduce");
    assert.equal(mgr.get().quality, "high");

    // Player can explicitly override reducedMotion off and back to follow OS
    let changeEvents = 0;
    const unsub = mgr.onChange(() => {
      changeEvents++;
    });

    mgr.set({ reducedMotion: false, uiFontScale: 1.25, reducedFlashEnabled: true, quality: "medium" });
    assert.equal(mgr.get().reducedMotion, false, "Player override disables reducedMotion despite OS flag");
    assert.equal(mgr.get().uiFontScale, 1.25);
    assert.equal(mgr.get().reducedFlashEnabled, true);
    assert.equal(mgr.get().quality, "medium");
    assert.ok(storage.map.has(GFX_STORAGE_KEY), "Persists to pixtel_gfx_settings_v1");
    assert.ok(changeEvents >= 1, "Notifies onChange listeners");

    // Reloading from localStorage preserves player override
    const reloaded = createGfxSettingsManager({
      storage,
      matchMedia: mockMatchMedia,
      defaultQuality: "high",
    });
    assert.equal(reloaded.get().reducedMotion, false, "Persisted player override survives reload");
    assert.equal(reloaded.get().quality, "medium");
    assert.equal(reloaded.get().uiFontScale, 1.25);
    reloaded.dispose();

    // Clearing player override returns to OS preference
    mgr.set({ reducedMotionOverride: null });
    assert.equal(mgr.get().reducedMotion, true, "Clearing override follows OS prefers-reduced-motion again");

    // Auto FPS fallback steps down 1 tier only when < 48 FPS
    mgr.set({ quality: "high", autoAdaptFps: true });
    const healthy = mgr.evaluateAutoQualityFallback(58);
    assert.equal(healthy.downgraded, false);
    assert.equal(mgr.get().quality, "high");

    const step1 = mgr.evaluateAutoQualityFallback(34);
    assert.equal(step1.downgraded, true);
    assert.equal(step1.nextQuality, "medium");
    const step2 = mgr.evaluateAutoQualityFallback(30);
    assert.equal(step2.nextQuality, "low");
    const step3 = mgr.evaluateAutoQualityFallback(22);
    assert.equal(step3.nextQuality, "off");
    const step4 = mgr.evaluateAutoQualityFallback(15);
    assert.equal(step4.downgraded, false);
    assert.equal(mgr.get().quality, "off");

    // Effective budget honors reducedMotion + reducedFlash caps
    const eff = getEffectiveVfxBudget("high", true, true);
    assert.ok(eff.maxLiveFx <= 6);
    assert.ok(eff.maxDots <= 16);
    assert.equal(eff.weatherScale, 0);
    assert.equal(eff.enableLighterPass, false);

    // Headless null-storage safety
    const headlessMgr = createGfxSettingsManager({ storage: null, matchMedia: null });
    headlessMgr.set({ quality: "low" });
    assert.equal(headlessMgr.get().quality, "low");
    headlessMgr.dispose();

    unsub();
    mgr.dispose();
    results.push("PASS · 4 Quality Tiers, pixtel_gfx_settings_v1 Storage, prefers-reduced-motion & Auto FPS Fallback");
  }

  // =========================================================================
  // 2. VFX MANAGER: BUDGETS, CO-OP THROTTLING, FAST PATH & LIGHTER CULLING
  // =========================================================================
  {
    const vfx = new VfxManager(480, 270);
    for (const tier of ["high", "medium", "low", "off"] as const) {
      vfx.setQualityTier(tier);
      vfx.clearAll();
      const budget = vfx.getBudget();
      for (let i = 0; i < 40; i++) {
        vfx.spawnLive("melee/sword-slash", { x: 100 + i, y: 100 });
        vfx.spawnPooled("hit-cyan", { x: 100 + i, y: 100 });
        vfx.spawnPixelDot(100, 100, 10, -10, "#5ef2ff");
      }
      const stats = vfx.getStats();
      assert.ok(stats.liveCount <= budget.maxLiveFx, `[${tier}] liveCount <= ${budget.maxLiveFx}`);
      assert.ok(stats.pooledCount <= budget.maxPooledFx, `[${tier}] pooledCount <= ${budget.maxPooledFx}`);
      assert.ok(stats.dotCount <= budget.maxDots, `[${tier}] dotCount <= ${budget.maxDots}`);
    }

    // Co-op remote ally throttling & dot suppression
    vfx.setQualityTier("medium");
    vfx.clearAll();
    vfx.spawnPixelDot(120, 120, 12, -12, "#ff88f2", 0.3, 1, { isRemoteAlly: true });
    assert.equal(vfx.getStats().dotCount, 0, "Remote ally pixel dots are suppressed");
    for (let i = 0; i < 12; i++) {
      vfx.spawnPooled("hit-fire", { x: 120, y: 120, isRemoteAlly: true });
    }
    assert.ok(
      vfx.getStats().allyPooledCount <= vfx.getBudget().coopAllyCap,
      "Remote ally VFX capped by coopAllyCap"
    );

    // Fast path drawAtlasInstance (0 save/restore when unrotated, unflipped, opaque) & lighter skip at low/off
    const spyHigh: SpyMetrics = { saveCalls: 0, restoreCalls: 0, lighterDraws: 0, colorDraws: 0, fillRects: [] };
    const ctxHigh = makeMockCanvas(spyHigh).getContext() as unknown as CanvasRenderingContext2D;
    const hitAtlas = vfx.getAtlas("hit-cyan");
    assert.ok(hitAtlas, "hit-cyan atlas available");

    vfx.setQualityTier("high");
    vfx.drawAtlasInstance(ctxHigh, hitAtlas, 100, 100, 0.05, 0, false, 1, 1);
    assert.equal(spyHigh.saveCalls, 0, "Fast path skips ctx.save()");
    assert.equal(spyHigh.restoreCalls, 0, "Fast path skips ctx.restore()");
    assert.equal(spyHigh.colorDraws, 1, "Color canvas drawn once");
    assert.equal(spyHigh.lighterDraws, 1, "High quality executes lighter pass");

    const spyLow: SpyMetrics = { saveCalls: 0, restoreCalls: 0, lighterDraws: 0, colorDraws: 0, fillRects: [] };
    const ctxLow = makeMockCanvas(spyLow).getContext() as unknown as CanvasRenderingContext2D;
    vfx.setQualityTier("low");
    vfx.drawAtlasInstance(ctxLow, hitAtlas, 100, 100, 0.05, 0, false, 1, 1);
    assert.equal(spyLow.colorDraws, 1, "Low quality still draws color canvas");
    assert.equal(spyLow.lighterDraws, 0, "Low quality skips lighter pass");

    const spyOff: SpyMetrics = { saveCalls: 0, restoreCalls: 0, lighterDraws: 0, colorDraws: 0, fillRects: [] };
    const ctxOff = makeMockCanvas(spyOff).getContext() as unknown as CanvasRenderingContext2D;
    vfx.setQualityTier("off");
    vfx.drawAtlasInstance(ctxOff, hitAtlas, 100, 100, 0.05, 0, false, 1, 1);
    assert.equal(spyOff.lighterDraws, 0, "Off quality skips lighter pass");

    // Data-driven Cues & Map Warmup
    vfx.setQualityTier("high");
    vfx.clearAll();
    const bakedCount = vfx.warmupForMap("meadow");
    assert.ok(bakedCount > 0, "warmupForMap bakes meadow presets");
    assert.ok(vfx.getStats().warmedMaps.includes("meadow"));
    for (const el of ALL_ELEMENTS) {
      assert.ok(getElementVfxCue(el), `Element cue exists for ${el}`);
    }
    for (const rarity of ["common", "uncommon", "rare", "epic", "cursed", "legendary"] as Rarity[]) {
      assert.ok(getChestOpenCue(rarity), `Chest open cue exists for ${rarity}`);
      assert.ok(getLootBeamCue(rarity), `Loot beam cue exists for ${rarity}`);
    }
    assert.ok(VFX_CUES.cue_level_up && VFX_CUES.cue_revive && VFX_CUES.cue_forge_success);
    assert.ok(vfx.spawnCue("cue_rx_fire_ice", { x: 160, y: 120 }));
    assert.ok(vfx.spawnCue("cue_level_up", { x: 160, y: 120 }));
    vfx.dispose();

    results.push("PASS · VfxManager Dynamic Budgets, Co-op Ally Throttle, 0-Save Fast Path, Lighter Skip & Cues");
  }

  // =========================================================================
  // 3. PROTECTED P0 TELEGRAPH POOL (NEVER EVICTED BY 100 NORMAL VFX SPAM) & 5 SHAPES
  // =========================================================================
  {
    const vfx = new VfxManager(480, 270);
    vfx.setQualityTier("low"); // Even with maxLiveFx = 8!

    // Spawn all 5 shapes into protected telegraphPool
    const shapes = ["circle", "cone", "line", "cross", "safe_zone"] as const;
    for (let i = 0; i < shapes.length; i++) {
      const entry = vfx.spawnLive("pixtel/boss-telegraph", {
        x: 120 + i * 30,
        y: 135,
        angle: i * 0.4,
        options: { shape: shapes[i], radius: 34, length: 64, halfWidth: 8 },
        maxLife: 1.5,
      });
      assert.ok(entry?.isTelegraph, `Telegraph shape ${shapes[i]} routed to telegraphPool`);
    }
    assert.equal(vfx.getStats().telegraphCount, 5);

    // Spam 100 normal VFX (including high legacy priorities)
    for (let i = 0; i < 100; i++) {
      vfx.spawnLive(i % 2 === 0 ? "melee/sword-slash" : "pixtel/prism-beam", {
        x: 240,
        y: 135,
        priority: (i % 6) + 1,
        maxLife: 1.2,
      });
    }

    const stats = vfx.getStats();
    assert.equal(stats.telegraphCount, 5, "0 telegraphs evicted after spamming 100 normal VFX");
    assert.ok(stats.liveCount <= 8, "Normal livePool strictly capped by quality tier budget");

    // Verify full 24-slot capacity of telegraphPool survives 100 normal VFX spam
    vfx.clearAll();
    vfx.setQualityTier("high");
    for (let i = 0; i < 24; i++) {
      vfx.spawnTelegraph({ x: 80 + i * 10, y: 135, options: { shape: shapes[i % 5], radius: 24 }, maxLife: 2.0 });
    }
    for (let i = 0; i < 100; i++) {
      vfx.spawnLive("melee/heavy-cleave", { x: 240, y: 135, priority: 6, maxLife: 1.5 });
    }
    assert.equal(vfx.getStats().telegraphCount, 24, "All 24 P0 telegraph slots survive 100 normal VFX spam");

    // Render all 5 shapes directly into PixelfxFrame & verify inked pixels + reducedFlash softening
    for (const shape of shapes) {
      const frame = createFrame(160, 160, -80, -80);
      const fx = createFx(bossTelegraphMod, {
        x: 0,
        y: 0,
        angle: 0.35,
        shape,
        radius: 36,
        length: 58,
        halfWidth: 7,
        halfCone: 0.55,
      });
      fx.update(0.84); // During Snap Flash window
      clearFrame(frame);
      fx.draw(frame, "back");
      let colorPixels = 0;
      let lightPixels = 0;
      for (let idx = 0; idx < frame.color.length; idx++) {
        if ((frame.color[idx] >>> 24) > 0) colorPixels++;
        if ((frame.light[idx] & 0xffffff) > 0) lightPixels++;
      }
      assert.ok(colorPixels > 30, `Boss telegraph shape '${shape}' renders crisp pixels (${colorPixels})`);
      assert.ok(lightPixels > 0, `Boss telegraph shape '${shape}' emits glow pixels`);
    }

    // Reduced flash lowers telegraph glow compared to normal snap flash
    const fNormal = createFrame(160, 160, -80, -80);
    const fxNormal = createFx(bossTelegraphMod, { x: 0, y: 0, shape: "circle", radius: 36, reducedFlash: false });
    fxNormal.update(0.84);
    fxNormal.draw(fNormal, "back");

    const fReduced = createFrame(160, 160, -80, -80);
    const fxReduced = createFx(bossTelegraphMod, { x: 0, y: 0, shape: "circle", radius: 36, reducedFlash: true });
    fxReduced.update(0.84);
    fxReduced.draw(fReduced, "back");

    let normalGlowSum = 0;
    let reducedGlowSum = 0;
    for (let i = 0; i < fNormal.light.length; i++) {
      normalGlowSum += fNormal.light[i] & 255;
      reducedGlowSum += fReduced.light[i] & 255;
    }
    assert.ok(reducedGlowSum < normalGlowSum, "reducedFlash dampens telegraph snap-flash luminance");

    // Verify VfxManager drawLayer("back") blits telegraphPool cleanly
    const spyBack: SpyMetrics = { saveCalls: 0, restoreCalls: 0, lighterDraws: 0, colorDraws: 0, fillRects: [] };
    const ctxBack = makeMockCanvas(spyBack).getContext() as unknown as CanvasRenderingContext2D;
    vfx.update(0.2);
    vfx.drawLayer(ctxBack, 0, 0, "back");
    assert.ok(spyBack.colorDraws >= 1, "VfxManager drawLayer('back') blits active telegraphs");

    vfx.dispose();
    results.push("PASS · Protected 24-Slot P0 TelegraphPool (Immune to 100 VFX Spam) & All 5 Boss Telegraph Shapes");
  }

  // =========================================================================
  // 4. JUICE CONTROLLER: CO-OP HITSTOP = 0, REFRACTORY, SHAKE & 2-PHASE FLASH
  // =========================================================================
  {
    const juice = new JuiceController(
      {
        quality: "high",
        screenShakeEnabled: true,
        screenShakeScale: 1,
        reducedFlashEnabled: false,
        reducedMotion: false,
        reducedMotionOverride: null,
        uiFontScale: 1,
        coopVfxClarity: "full",
        autoAdaptFps: true,
      },
      false
    );

    // Co-op mode NEVER freezes world simulation
    const coopRes = juice.triggerHitstop({
      durationMs: 120,
      coopConnected: true,
      targetId: "boss_1",
    });
    assert.equal(coopRes.worldHitstopSec, 0, "Co-op worldHitstopSec MUST be 0");
    assert.equal(juice.getWorldHitstopSec(), 0, "Co-op internal world hitstop stays 0");
    assert.ok(coopRes.targetMicroFreezeMs > 0, "Co-op transfers weight to targetMicroFreezeMs");
    assert.ok(juice.getTargetMicroFreezeSec("boss_1") > 0, "Target micro-freeze timer is active");

    // Solo mode caps hitstop at 150ms & enforces 80ms refractory gate for micro-hits (< 25ms)
    const soloCap = juice.triggerHitstop({ durationMs: 300, coopConnected: false });
    assert.equal(soloCap.worldHitstopSec, 0.15, "Solo hitstop hard-capped at 150ms");
    juice.update(0.16); // Hitstop just ended -> within 80ms refractory window
    const microGated = juice.triggerHitstop({ durationMs: 16, coopConnected: false });
    assert.equal(microGated.suppressedByRefractory, true, "Micro-hitstop < 25ms gated within 80ms refractory window");
    assert.equal(microGated.worldHitstopSec, 0);

    const critBypass = juice.triggerHitstop({ durationMs: 20, coopConnected: false, crit: true });
    assert.equal(critBypass.suppressedByRefractory, false, "Crit bypasses refractory gate");
    assert.equal(critBypass.worldHitstopSec, 0.02);

    // Directional integer pixel-locked screen shake (28-45Hz, max 7px)
    juice.triggerShake({ ampPx: 14, angleRad: 0, freqHz: 38, decay: "exp_12" });
    assert.equal(juice.getShakeAmplitude(), 7, "Screen shake capped at 7 px");
    juice.update(0.016);
    const off = juice.getShakeOffset();
    assert.ok(Number.isInteger(off.x) && Number.isInteger(off.y), "Shake offset is integer pixel-locked");
    assert.ok(Math.abs(off.x) <= 7 && Math.abs(off.y) <= 7, "Shake offset stays within +-7 px");

    // Disable shake via screenShakeEnabled=false, reducedMotion=true, quality='off'
    juice.applySettings({
      quality: "high",
      screenShakeEnabled: false,
      screenShakeScale: 0,
      reducedFlashEnabled: false,
      reducedMotion: false,
      reducedMotionOverride: null,
      uiFontScale: 1,
      coopVfxClarity: "full",
      autoAdaptFps: true,
    });
    assert.equal(juice.triggerShake({ ampPx: 5 }), 0);
    assert.deepEqual(juice.getShakeOffset(), { x: 0, y: 0 });

    juice.applySettings({
      quality: "off",
      screenShakeEnabled: true,
      screenShakeScale: 1,
      reducedFlashEnabled: false,
      reducedMotion: false,
      reducedMotionOverride: null,
      uiFontScale: 1,
      coopVfxClarity: "minimal",
      autoAdaptFps: true,
    });
    assert.equal(juice.triggerShake({ ampPx: 5 }), 0, "Quality 'off' disables screen shake");

    juice.applySettings({
      quality: "high",
      screenShakeEnabled: true,
      screenShakeScale: 1,
      reducedFlashEnabled: false,
      reducedMotion: true,
      reducedMotionOverride: true,
      uiFontScale: 1,
      coopVfxClarity: "full",
      autoAdaptFps: true,
    });
    assert.equal(juice.triggerShake({ ampPx: 5 }), 0, "reducedMotion disables screen shake");

    // 2-Phase Hit Flash + Reduced Flash <= 0.4 alpha & <= 3 Hz strobe lock
    juice.reset();
    juice.applySettings({
      quality: "high",
      screenShakeEnabled: true,
      screenShakeScale: 1,
      reducedFlashEnabled: false,
      reducedMotion: false,
      reducedMotionOverride: null,
      uiFontScale: 1,
      coopVfxClarity: "full",
      autoAdaptFps: true,
    });

    const f1 = juice.triggerHitFlash("mob_1", { whiteFrames: 2, tintFrames: 3, tintColor: "#ff5533" });
    assert.equal(f1.active, true);
    assert.equal(f1.phase, "white");
    assert.equal(f1.color, "#ffffff");
    juice.update(0.04); // Past 2 white frames (~33ms) -> now in Phase 2 tint
    const f2 = juice.getHitFlash("mob_1");
    assert.equal(f2.active, true);
    assert.equal(f2.phase, "tint");
    assert.equal(f2.color, "#ff5533");

    // Reduced flash caps alpha <= 0.4 and throttles rapid strobes <= 3 Hz (334ms)
    juice.reset();
    juice.applySettings({
      quality: "high",
      screenShakeEnabled: true,
      screenShakeScale: 1,
      reducedFlashEnabled: true,
      reducedMotion: false,
      reducedMotionOverride: null,
      uiFontScale: 1,
      coopVfxClarity: "full",
      autoAdaptFps: true,
    });
    const rf1 = juice.triggerHitFlash("mob_2", { whiteFrames: 2, tintFrames: 3, tintColor: "#38e8ff" });
    assert.equal(rf1.active, true);
    assert.ok(rf1.alpha <= 0.4, `Reduced flash white alpha (${rf1.alpha}) <= 0.4`);
    assert.equal(rf1.throttledBy3Hz, false);

    juice.update(0.1); // 100ms < 334ms (would exceed 3 Hz!)
    const rfFast = juice.triggerHitFlash("mob_2", { whiteFrames: 2, tintFrames: 3, tintColor: "#38e8ff" });
    assert.equal(rfFast.throttledBy3Hz, true, "Rapid strobe < 334ms is locked <= 3 Hz");

    juice.update(0.25); // Total 350ms >= 334ms
    const rfAllowed = juice.triggerHitFlash("mob_2", { whiteFrames: 2, tintFrames: 3, tintColor: "#38e8ff" });
    assert.equal(rfAllowed.throttledBy3Hz, false, "Flash permitted again after 334ms (<= 3 Hz)");
    assert.ok(rfAllowed.alpha <= 0.4);

    juice.dispose();
    results.push("PASS · JuiceController (Co-op Hitstop=0, 150ms Cap, 80ms Refractory, 7px Int Shake, 2-Phase Flash <=3Hz)");
  }

  // =========================================================================
  // 5. VIETNAMESE CANVAS FONT ("GỤC", "CHÍ MẠNG!", "PHÁ GIÁP!", "SỐC NHIỆT!", "Ư Ơ Ễ Ặ")
  // =========================================================================
  {
    // Preserve ASCII glyph counts tested by featureTests.ts
    let miniBr = 0;
    let bigBr = 0;
    rasterText("[]", "mini", () => miniBr++);
    rasterText("[]", "big", () => bigBr++);
    assert.equal(miniBr, 14);
    assert.equal(bigBr, 22);

    // Specifically verify "GỤC" draws pixels for 'Ụ' (not dropped into "G C")
    const ptsGuc: Array<{ x: number; y: number }> = [];
    rasterText("GỤC", "mini", (gx: number, gy: number) => ptsGuc.push({ x: gx, y: gy }));

    const ptsGC: Array<{ x: number; y: number }> = [];
    rasterText("G C", "mini", (gx: number, gy: number) => ptsGC.push({ x: gx, y: gy }));

    assert.ok(ptsGuc.length > ptsGC.length + 10, "'GỤC' draws full glyph pixels for 'Ụ' compared to 'G C'");

    const gWidth = textWidth("G", "mini");
    const uWithDotWidth = textWidth("Ụ", "mini");
    const uStart = gWidth + 1;
    const uEnd = uStart + uWithDotWidth;
    const uBodyPixels = ptsGuc.filter((p) => p.x >= uStart && p.x < uEnd && p.y >= 0 && p.y <= 4);
    const uDotPixels = ptsGuc.filter((p) => p.x >= uStart && p.x < uEnd && p.y >= 5);
    assert.ok(uBodyPixels.length >= 10, `Character 'Ụ' body pixels rendered (${uBodyPixels.length})`);
    assert.ok(uDotPixels.length >= 1, `Character 'Ụ' nặng dot below rendered (${uDotPixels.length})`);

    // Verify all 134 Vietnamese accented characters render non-empty in BOTH mini and big
    const vnUpper = "ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ";
    const vnAll134 = vnUpper + vnUpper.toLowerCase();
    assert.equal(vnAll134.length, 134, "Verifying exact 134 Vietnamese accented characters");

    for (const fontName of ["mini", "big"] as const) {
      for (const ch of vnAll134) {
        let count = 0;
        rasterText(ch, fontName, () => count++);
        assert.ok(count > 0, `Font '${fontName}' renders non-empty pixels for '${ch}'`);
        assert.ok(textWidth(ch, fontName) > 0, `Font '${fontName}' measures positive width for '${ch}'`);
      }
    }

    // Verify NFD decomposed input also renders identically
    const nfdGuc = "GỤC".normalize("NFD");
    let nfdCount = 0;
    rasterText(nfdGuc, "mini", () => nfdCount++);
    assert.equal(nfdCount, ptsGuc.length, "NFD decomposed 'GỤC' renders identical pixels to NFC");

    // Verify vnCanvasFont & VfxManager draw critical Vietnamese strings on mock 480x270 canvas
    const spyText: SpyMetrics = { saveCalls: 0, restoreCalls: 0, lighterDraws: 0, colorDraws: 0, fillRects: [] };
    const ctxText = makeMockCanvas(spyText).getContext() as unknown as CanvasRenderingContext2D;
    const requiredLabels = ["GỤC!", "CHÍ MẠNG!", "PHÁ GIÁP!", "SỐC NHIỆT!", "Ư Ơ Ễ Ặ"];
    vnCanvasFont.clear();
    vnCanvasFont.warmup(requiredLabels);
    for (const label of requiredLabels) {
      const before = spyText.fillRects.length;
      vnCanvasFont.draw(ctxText, label, 240, 120, { font: "big", color: "#ffe25a", align: "center" });
      assert.ok(spyText.fillRects.length > before, `vnCanvasFont draws '${label}' cleanly`);
    }

    const vfxText = new VfxManager(480, 270);
    vfxText.spawnDamageText(240, 140, "SỐC NHIỆT!", { crit: true, reaction: true, color: "#ff9944" });
    vfxText.spawnDamageText(240, 140, "GỤC!", { color: "#ff5268" });
    const beforeDraw = spyText.fillRects.length;
    vfxText.drawLayer(ctxText, 0, 0, "front");
    assert.ok(spyText.fillRects.length > beforeDraw, "VfxManager draws Vietnamese floating text onto canvas");
    vfxText.dispose();

    results.push("PASS · Vietnamese Canvas Font (134 Accented Glyphs, 'GỤC' with 'Ụ' Dot, 0-GC Cache & VfxManager)");
  }

  return results;
}

function isDirectCliRun(): boolean {
  try {
    const argv1 = process.argv[1];
    if (!argv1) return false;
    return pathToFileURL(path.resolve(argv1)).href === import.meta.url;
  } catch {
    return false;
  }
}

if (isDirectCliRun()) {
  const passed = runG2VfxSuite();
  console.log("========================================================");
  console.log("  PIXTEL G2 VFX PLATFORM TEST SUITE");
  console.log("========================================================");
  for (const line of passed) {
    console.log(`  ✓ ${line}`);
  }
  console.log(`========================================================`);
  console.log(`  ALL ${passed.length}/${passed.length} G2 VFX CHECKS PASSED CLEANLY!`);
}
