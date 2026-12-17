import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import codixelEnemiesMeta from "../src/assets/codixel-enemies.json";
import { CLASSES } from "../src/data/classes";
import { ITEMS } from "../src/data/items";
import { ALL_NPCS } from "../src/data/regionalNpcs";
import type { ClassId, EquipSlot, ItemInstance, MapId } from "../src/data/types";
import { TILE_SIZE } from "../src/data/worldConfig";
import { PixTelOpenWorldGame } from "../src/game";
import { ColorRestorationSystem } from "../src/graphics/colorRestoration";
import {
  CreateSceneRenderer,
  releaseCreateSceneOffscreenCaches,
} from "../src/graphics/createScene";
import {
  drawCodixelEnemy,
  getEnemyRenderPerfStats,
} from "../src/graphics/enemyAtlas";
import {
  drawPa1ClassAltar,
  getPa1ClassAltarFrame,
  getPa1TrialFrame,
} from "../src/graphics/envInteractableModels";
import {
  INTRO_TOTAL_DURATION,
  LoginSceneRenderer,
  releaseLoginSceneOffscreenCaches,
} from "../src/graphics/loginScene";
import {
  ALL_PA1_NPC_KINDS,
  MAX_NPC_CACHE,
  drawPa1Npc,
  getNpcCacheStats,
  getPa1NpcFrame,
  isPa1Npc,
  npcIdToPa1Kind,
} from "../src/graphics/npcModels";
import { getPa1ChestFrame } from "../src/graphics/chestModels";
import {
  drawPa1ArenaTotem,
  drawPa1Waypoint,
  getPa1WaypointFrame,
} from "../src/graphics/pillarModels";
import { hexToU32 } from "../src/graphics/pixelCraft";
import { sprites } from "../src/graphics/pixelSprites";
import {
  drawPixelfxHero,
  getClassShowcaseEquipment,
  getOrBakePixelfxHero,
  getPixelfxHeroCacheStats,
} from "../src/graphics/pixelfxHeroModels";
import { drawPa1Portal, getPa1PortalFrame } from "../src/graphics/portalModels";
import { TileRenderer } from "../src/graphics/tileRenderer";
import { InventoryModalUI } from "../src/ui/InventoryModal";
import {
  WorldAtmosphereSystem,
  getPixelLightStamp,
} from "../src/graphics/worldAtmosphere";
import { FxAtlas } from "../src/vfx/fxAtlas";
import {
  clampFinite,
  createQualityGovernor,
  createSafeCanvas,
  detectInitialQualityTier,
  getQualityBudgets,
  isCanvasDrawable,
  isPreGameIntroActive,
  releaseCanvas,
  safeDrawImage,
  safeDrawSubImage,
  setPreGameIntroActive,
  type GraphicsQualityTier,
} from "../src/vfx/graphicsSafety";
import { READY, posedStyled } from "../src/vfx/pixelfx/core/index.js";
import type { PixelfxPosedSprite, PixelfxPosedTheme } from "../src/vfx/pixelfxTypes";
import {
  PIXELFX_MODS,
  VfxManager,
  type GroundDecalKind,
  type LightDrawCollector,
} from "../src/vfx/vfxManager";
import { TileKind, WorldMap } from "../src/world/worldMap";

// =============================================================================
// Suite 64: Ultra-HD Graphics Overhaul, 13-NPC PA1, Weapons, Atmosphere,
//           VRAM Lifecycle, 600-Frame Soak & Crash Resilience
// =============================================================================

type PosedStyledFn = (
  pose: Record<string, unknown>,
  theme?: PixelfxPosedTheme,
  scale?: number
) => PixelfxPosedSprite;

const posedStyledTyped = posedStyled as unknown as PosedStyledFn;

function diffUint32Buffers(a: Uint32Array, b: Uint32Array): number {
  const len = Math.min(a.length, b.length);
  let diff = 0;
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) diff++;
  }
  return diff;
}

function rasterizePosedToGrid(spr: PixelfxPosedSprite, w = 96, h = 96, ax = 48, ay = 80): Uint32Array {
  const grid = new Uint32Array(w * h);
  for (let i = 0; i < spr.n; i++) {
    const px = ax + spr.xs[i];
    const py = ay + spr.ys[i];
    if (px >= 0 && py >= 0 && px < w && py < h) {
      grid[py * w + px] = spr.color[i];
    }
  }
  return grid;
}

function feedGovernorWindow(
  gov: ReturnType<typeof createQualityGovernor>,
  msPerFrame: number
): GraphicsQualityTier {
  const frameCount = Math.max(45, Math.ceil(1500 / msPerFrame));
  let tier = gov.getTier();
  for (let i = 0; i < frameCount; i++) {
    tier = gov.recordFrame(msPerFrame);
  }
  return tier;
}

export async function runUltraHdGraphicsAndStabilityTests(
  makeMockCanvas: () => unknown
): Promise<string> {
  // ---------------------------------------------------------------------------
  // 1. src/vfx/graphicsSafety.ts — Budgets, Tier Detection, Canvas Safety & Governor
  // ---------------------------------------------------------------------------
  {
    const hi = getQualityBudgets("high");
    const med = getQualityBudgets("medium");
    const lo = getQualityBudgets("low");
    assert.equal(hi.tier, "high");
    assert.equal(hi.maxAmbientParticles, 48);
    assert.equal(hi.maxGroundDecals, 36);
    assert.equal(hi.maxLiveFx, 26);
    assert.equal(hi.maxDots, 180);
    assert.equal(hi.mobLightLodThreshold, 25);
    assert.equal(hi.tileLightPools, "full");
    assert.equal(hi.floraAnimHz, 4);
    assert.equal(hi.atlasCacheCap, 72);

    assert.equal(med.tier, "medium");
    assert.equal(med.maxAmbientParticles, 20);
    assert.equal(med.maxGroundDecals, 16);
    assert.equal(med.tileLightPools, "near");
    assert.equal(med.floraAnimHz, 2);
    assert.equal(med.atlasCacheCap, 56);

    assert.equal(lo.tier, "low");
    assert.equal(lo.maxAmbientParticles, 0);
    assert.equal(lo.maxGroundDecals, 0);
    assert.equal(lo.tileLightPools, "off");
    assert.equal(lo.floraAnimHz, 0);
    assert.equal(lo.atlasCacheCap, 44);

    assert.ok(hi.maxLiveFx > med.maxLiveFx && med.maxLiveFx > lo.maxLiveFx);
    assert.ok(hi.maxDots > med.maxDots && med.maxDots > lo.maxDots);
    assert.ok(hi.mobLightLodThreshold > med.mobLightLodThreshold && med.mobLightLodThreshold > lo.mobLightLodThreshold);
    assert.equal(
      getQualityBudgets("invalid" as unknown as GraphicsQualityTier).tier,
      "high",
      "Unknown quality tier falls back to high budgets"
    );

    // detectInitialQualityTier desktop vs mobile UA / deviceMemory / coarse pointer
    const initTier = detectInitialQualityTier();
    assert.ok(initTier === "high" || initTier === "medium");
    const origNavDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    const winRef = globalThis.window as unknown as { matchMedia?: (q: string) => { matches: boolean } };
    const origMatchMedia = winRef?.matchMedia;
    try {
      Object.defineProperty(globalThis, "navigator", {
        value: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", deviceMemory: 8 },
        configurable: true,
      });
      assert.equal(detectInitialQualityTier(), "medium", "Mobile UA detects medium tier");

      Object.defineProperty(globalThis, "navigator", {
        value: { userAgent: "Mozilla/5.0 (X11; Linux x86_64)", deviceMemory: 4 },
        configurable: true,
      });
      assert.equal(detectInitialQualityTier(), "medium", "Low deviceMemory (<=4GB) detects medium tier");

      Object.defineProperty(globalThis, "navigator", {
        value: { userAgent: "Mozilla/5.0 (X11; Linux x86_64)", deviceMemory: 16 },
        configurable: true,
      });
      if (winRef) {
        winRef.matchMedia = () => ({ matches: true });
        assert.equal(detectInitialQualityTier(), "medium", "Coarse pointer detects medium tier");
        winRef.matchMedia = () => ({ matches: false });
      }
      assert.equal(detectInitialQualityTier(), "high", "Desktop high-memory device detects high tier");
    } finally {
      if (origNavDesc) {
        Object.defineProperty(globalThis, "navigator", origNavDesc);
      }
      if (winRef) {
        if (origMatchMedia === undefined) delete winRef.matchMedia;
        else winRef.matchMedia = origMatchMedia;
      }
    }

    // clampFinite
    assert.equal(clampFinite(42, 10, 100, 50), 42);
    assert.equal(clampFinite(-5, 10, 100, 50), 10);
    assert.equal(clampFinite(500, 10, 100, 50), 100);
    assert.equal(clampFinite(Number.NaN, 10, 100, 50), 50);
    assert.equal(clampFinite(Number.POSITIVE_INFINITY, 10, 100, 50), 50);
    assert.equal(clampFinite(Number.NEGATIVE_INFINITY, 10, 100, 50), 50);

    // createSafeCanvas — 0 / negative / NaN / oversized clamp
    const cNormal = createSafeCanvas(64, 32);
    assert.equal(cNormal.canvas.width, 64);
    assert.equal(cNormal.canvas.height, 32);
    assert.ok(cNormal.ctx !== null);
    assert.equal(cNormal.ctx!.imageSmoothingEnabled, false);

    const cZero = createSafeCanvas(0, 0);
    assert.equal(cZero.canvas.width, 1);
    assert.equal(cZero.canvas.height, 1);

    const cNeg = createSafeCanvas(-40, -1);
    assert.equal(cNeg.canvas.width, 1);
    assert.equal(cNeg.canvas.height, 1);

    const cNaN = createSafeCanvas(Number.NaN, Number.NEGATIVE_INFINITY);
    assert.equal(cNaN.canvas.width, 1);
    assert.equal(cNaN.canvas.height, 1);

    const cHuge = createSafeCanvas(99999, 8192);
    assert.equal(cHuge.canvas.width, 2048);
    assert.equal(cHuge.canvas.height, 2048);

    // releaseCanvas & isCanvasDrawable
    assert.equal(isCanvasDrawable(cNormal.canvas), true);
    releaseCanvas(cNormal.canvas);
    assert.equal(cNormal.canvas.width, 0);
    assert.equal(cNormal.canvas.height, 0);
    assert.equal(isCanvasDrawable(cNormal.canvas), false);
    releaseCanvas(null);
    releaseCanvas(undefined);
    assert.equal(isCanvasDrawable(null), false);
    assert.equal(isCanvasDrawable(undefined), false);
    assert.equal(
      isCanvasDrawable({ complete: false, naturalWidth: 64, naturalHeight: 64 } as unknown as HTMLImageElement),
      false
    );
    assert.equal(
      isCanvasDrawable({ complete: true, naturalWidth: 0, naturalHeight: 64 } as unknown as HTMLImageElement),
      false
    );
    assert.equal(
      isCanvasDrawable({ complete: true, naturalWidth: 64, naturalHeight: 64 } as unknown as HTMLImageElement),
      true
    );

    // safeDrawImage & safeDrawSubImage
    const dstCanvas = makeMockCanvas() as HTMLCanvasElement;
    const dstCtx = dstCanvas.getContext("2d")!;
    let drawCalls = 0;
    dstCtx.drawImage = (() => {
      drawCalls++;
    }) as unknown as typeof dstCtx.drawImage;

    const srcOk = createSafeCanvas(32, 32).canvas;
    assert.equal(safeDrawImage(dstCtx, srcOk, 10, 20), true);
    assert.equal(safeDrawImage(dstCtx, srcOk, 10, 20, 16, 16), true);
    assert.equal(safeDrawSubImage(dstCtx, srcOk, 0, 0, 16, 16, 4, 4, 16, 16), true);
    assert.equal(drawCalls, 3);

    // Invalid inputs rejected without throwing or drawing
    assert.equal(safeDrawImage(null, srcOk, 0, 0), false);
    assert.equal(safeDrawImage(dstCtx, cNormal.canvas, 0, 0), false, "Released 0x0 canvas rejected");
    assert.equal(safeDrawImage(dstCtx, srcOk, Number.NaN, 0), false);
    assert.equal(safeDrawImage(dstCtx, srcOk, 0, 0, -4, 10), false);
    assert.equal(safeDrawSubImage(dstCtx, cNormal.canvas, 0, 0, 8, 8, 0, 0, 8, 8), false);
    assert.equal(safeDrawSubImage(dstCtx, srcOk, 0, 0, 0, 8, 0, 0, 8, 8), false);
    assert.equal(safeDrawSubImage(dstCtx, srcOk, Number.NaN, 0, 8, 8, 0, 0, 8, 8), false);
    assert.equal(drawCalls, 3, "Invalid draws never invoke ctx.drawImage");

    // Throwing drawImage is swallowed gracefully
    const throwCtx = (makeMockCanvas() as HTMLCanvasElement).getContext("2d")!;
    throwCtx.drawImage = (() => {
      throw new Error("Simulated GPU blit failure");
    }) as unknown as typeof throwCtx.drawImage;
    assert.equal(safeDrawImage(throwCtx, srcOk, 0, 0), false);
    assert.equal(safeDrawSubImage(throwCtx, srcOk, 0, 0, 8, 8, 0, 0, 8, 8), false);

    // createQualityGovernor hysteresis
    const gov = createQualityGovernor("high");
    assert.equal(gov.getTier(), "high");
    assert.equal(gov.recordFrame(Number.NaN), "high");
    assert.equal(gov.recordFrame(-10), "high");
    assert.equal(gov.recordFrame(0), "high");

    // 1 slow window (>28ms, >=45 samples, >=1500ms) keeps "high"
    assert.equal(feedGovernorWindow(gov, 34), "high", "1 slow window does not step down yet");
    // 2nd consecutive slow window steps down high -> medium
    assert.equal(feedGovernorWindow(gov, 34), "medium", "2 consecutive >28ms windows step down high -> medium");
    // 1 slow window + 1 neutral window (22ms) resets slow streak
    assert.equal(feedGovernorWindow(gov, 34), "medium");
    assert.equal(feedGovernorWindow(gov, 22), "medium", "Neutral window resets slow streak");
    assert.equal(feedGovernorWindow(gov, 34), "medium", "Single slow window after reset keeps medium");
    // 2nd consecutive slow window steps down medium -> low
    assert.equal(feedGovernorWindow(gov, 34), "low", "2 consecutive >28ms windows step down medium -> low");
    // Stays clamped at low
    assert.equal(feedGovernorWindow(gov, 34), "low");
    assert.equal(feedGovernorWindow(gov, 34), "low");

    // 3 consecutive fast windows (<18ms) keep "low" (requires 4 consecutive!)
    assert.equal(feedGovernorWindow(gov, 15.5), "low");
    assert.equal(feedGovernorWindow(gov, 15.5), "low");
    assert.equal(feedGovernorWindow(gov, 15.5), "low", "3 fast windows keep low");
    // 4th consecutive fast window steps up low -> medium
    assert.equal(feedGovernorWindow(gov, 15.5), "medium", "4 consecutive <18ms windows step up low -> medium");
    // 4 more consecutive fast windows step up medium -> high
    for (let w = 0; w < 3; w++) assert.equal(feedGovernorWindow(gov, 15.5), "medium");
    assert.equal(feedGovernorWindow(gov, 15.5), "high", "4 consecutive <18ms windows step up medium -> high");

    // Manual override + auto reset
    gov.setManualTier("low");
    assert.equal(gov.getTier(), "low");
    assert.equal(gov.getBudgets().tier, "low");
    for (let w = 0; w < 5; w++) assert.equal(feedGovernorWindow(gov, 14), "low");
    gov.setManualTier("auto");
    assert.equal(gov.getTier(), "high", "setManualTier('auto') resumes auto tier");
    gov.setManualTier("low");
    gov.reset("medium");
    assert.equal(gov.getTier(), "medium", "reset() clears manual override and sets initial auto tier");
  }

  // ---------------------------------------------------------------------------
  // 2. 600-Frame Stress Soak & VRAM/Crash Resilience
  // ---------------------------------------------------------------------------
  {
    const world = new WorldMap();
    const atmos = new WorldAtmosphereSystem();
    const vfx = new VfxManager(480, 270);
    vfx.setQualityTier("high");
    const soakCanvas = makeMockCanvas() as HTMLCanvasElement;
    const soakCtx = soakCanvas.getContext("2d")!;

    const allBiomes: readonly MapId[] = [
      "town",
      "meadow",
      "quartz",
      "amber",
      "ruins",
      "marsh",
      "beach",
      "ice_cave",
      "volcano",
      "dungeon_sanctum",
    ];
    const decalKinds: readonly GroundDecalKind[] = ["scorch", "frost", "volt", "quake", "void"];
    const tiers: readonly GraphicsQualityTier[] = ["high", "medium", "low", "high"];

    let maxObservedDecals = 0;
    let maxObservedDots = 0;
    for (let frame = 0; frame < 600; frame++) {
      const dt = 1 / 60;
      const t = frame * dt;
      const biome = allBiomes[Math.floor(frame / 60) % allBiomes.length]!;
      const tier = tiers[Math.floor(frame / 150) % tiers.length]!;
      vfx.setQualityTier(tier);

      const camX = 68 * TILE_SIZE + Math.sin(t) * 64;
      const camY = 70 * TILE_SIZE + Math.cos(t) * 48;

      atmos.update(dt, biome, camX, camY, 480, 270, tier);
      if (frame % 3 === 0) {
        vfx.spawnGroundDecal(camX + 200 + (frame % 7) * 8, camY + 130, decalKinds[frame % decalKinds.length]!, 1);
      }
      if (frame % 4 === 0) {
        vfx.spawnImpactSparks(camX + 220, camY + 135, frame * 0.35, "#ffe066", 8);
      }

      vfx.update(dt);
      vfx.drawGroundDecals(soakCtx, camX, camY, 480, 270);
      atmos.emitLightPools(vfx.lightCollector, world, camX, camY, 480, 270, t, tier);
      atmos.draw(soakCtx, camX, camY, vfx.lightCollector, tier);
      vfx.drawLayer(soakCtx, camX, camY, "back");
      vfx.drawLayer(soakCtx, camX, camY, "front");
      vfx.flushBatchedLights(soakCtx);
      atmos.drawAtmosphereFrame(soakCtx, 480, 270, biome, tier);

      const activeDecals = (vfx as unknown as { decalActiveCount: number }).decalActiveCount;
      const activeDots = (vfx as unknown as { dotCount: number }).dotCount;
      if (activeDecals > maxObservedDecals) maxObservedDecals = activeDecals;
      if (activeDots > maxObservedDots) maxObservedDots = activeDots;
      assert.ok(activeDecals <= 36, `Frame ${frame}: decals capped <= 36 (got ${activeDecals})`);
      assert.ok(activeDots <= 180, `Frame ${frame}: dots capped <= 180 (got ${activeDots})`);
    }
    assert.ok(maxObservedDecals > 0 && maxObservedDecals <= 36);
    assert.ok(maxObservedDots > 0 && maxObservedDots <= 180);

    // Atmosphere NaN resilience + dispose() VRAM release + clean re-bake
    atmos.update(Number.NaN, "town", Number.NaN, Number.POSITIVE_INFINITY, 480, 270, "high");
    atmos.draw(soakCtx, Number.NaN, 0, vfx.lightCollector, "high");
    const cachedStamp = getPixelLightStamp("torch", 32);
    assert.ok(cachedStamp && isCanvasDrawable(cachedStamp));
    atmos.dispose();
    assert.equal(cachedStamp!.width, 0, "dispose() releases cached Bayer light stamp width=0");
    assert.equal(cachedStamp!.height, 0, "dispose() releases cached Bayer light stamp height=0");
    const rebakedStamp = getPixelLightStamp("torch", 32);
    assert.ok(rebakedStamp && isCanvasDrawable(rebakedStamp), "Light stamp re-bakes cleanly after dispose()");

    // VfxManager: externalLights cap <= 512, decals <= 36, NaN resize resilience
    vfx.setQualityTier("high");
    vfx.clearAll();
    for (let i = 0; i < 120; i++) {
      vfx.spawnGroundDecal(100 + i, 100, decalKinds[i % decalKinds.length]!, 1);
    }
    assert.equal(
      (vfx as unknown as { decalActiveCount: number }).decalActiveCount,
      36,
      "Ground decals strictly ring-buffered at <= 36"
    );
    vfx.spawnGroundDecal(Number.NaN, 100, "scorch", 1);
    vfx.spawnImpactSparks(Number.NaN, Number.NaN, Number.NaN, "#ffffff", 10);

    let flushedLights = 0;
    const lightSpyCtx = (makeMockCanvas() as HTMLCanvasElement).getContext("2d")!;
    lightSpyCtx.drawImage = (() => {
      flushedLights++;
    }) as unknown as typeof lightSpyCtx.drawImage;
    for (let i = 0; i < 700; i++) {
      vfx.lightCollector.push(rebakedStamp!, i % 400, (i * 3) % 240, 0.5);
    }
    vfx.flushBatchedLights(lightSpyCtx);
    assert.equal(flushedLights, 512, "externalLights strictly capped at 512");
    assert.equal(
      (vfx as unknown as { externalLightCount: number }).externalLightCount,
      0,
      "externalLightCount resets cleanly after flush"
    );

    const nanVfx = new VfxManager(Number.NaN, -5);
    assert.equal(nanVfx.w, 480, "VfxManager constructor recovers NaN width to 480");
    assert.equal(nanVfx.h, 64, "VfxManager constructor clamps negative height to 64");
    nanVfx.resize(Number.NaN, -5);
    assert.equal(nanVfx.w, 480, "VfxManager resize(NaN, -5) keeps safe finite width");
    assert.equal(nanVfx.h, 64, "VfxManager resize(NaN, -5) clamps negative height to 64");
    nanVfx.resize(Number.POSITIVE_INFINITY, 99999);
    assert.equal(nanVfx.w, 480);
    assert.equal(nanVfx.h, 1024);

    // FxAtlas LRU eviction + releaseCanvas
    const localAtlas = new FxAtlas(8);
    const sparkMod = PIXELFX_MODS["impacts/hit-spark"];
    assert.ok(sparkMod, "impacts/hit-spark pixelfx module exists");
    const firstAtlas = localAtlas.get("lru-0", sparkMod, { fps: 12 });
    const secondAtlas = localAtlas.get("lru-1", sparkMod, { fps: 12 });
    for (let i = 2; i < 8; i++) {
      localAtlas.get(`lru-${i}`, sparkMod, { fps: 12 });
    }
    // Promote lru-0 to MRU so lru-1 is evicted first
    localAtlas.get("lru-0", sparkMod, { fps: 12 });
    for (let i = 8; i < 12; i++) {
      localAtlas.get(`lru-${i}`, sparkMod, { fps: 12 });
    }
    const atlasStats = localAtlas.getCacheStats();
    assert.equal(atlasStats.size, 8, "FxAtlas size bounded to maxEntries");
    assert.equal(atlasStats.evictions, 4, "FxAtlas recorded 4 LRU evictions");
    assert.equal(secondAtlas.colorCanvas.width, 0, "Evicted FxAtlas colorCanvas released (w=0)");
    assert.equal(secondAtlas.colorCanvas.height, 0, "Evicted FxAtlas colorCanvas released (h=0)");
    assert.equal(secondAtlas.lightCanvas.width, 0, "Evicted FxAtlas lightCanvas released (w=0)");
    assert.equal(secondAtlas.lightCanvas.height, 0, "Evicted FxAtlas lightCanvas released (h=0)");
    assert.equal(isCanvasDrawable(firstAtlas.colorCanvas), true, "Promoted MRU FxAtlas entry survives");
    localAtlas.clear();
    assert.equal(firstAtlas.colorCanvas.width, 0, "FxAtlas.clear() releases remaining canvases");
    assert.equal(localAtlas.getCacheStats().size, 0);

    // FRAME_CACHE LRU eviction + releaseCanvas
    const heroClasses: ClassId[] = CLASSES.map((c) => c.id);
    const heroSentinel = getOrBakePixelfxHero("prism_knight", {}, "idle", 0, 1, "right", 0.29);
    const heroSentinelWhite = heroSentinel.whiteCanvas;
    assert.equal(isCanvasDrawable(heroSentinel.colorCanvas), true);
    assert.equal(isCanvasDrawable(heroSentinelWhite), true);
    // 5 classes * 4 frames * 2 facings * 11 scales = 440 unique keys (> MAX_CACHE_SIZE=420)
    for (let sIdx = 0; sIdx < 11; sIdx++) {
      const sc = 0.4 + sIdx * 0.01;
      for (const cid of heroClasses) {
        for (let f = 0; f < 4; f++) {
          getOrBakePixelfxHero(cid, {}, "idle", f, 1, "right", sc);
          getOrBakePixelfxHero(cid, {}, "idle", f, -1, "left", sc);
        }
      }
    }
    const heroCacheStats = getPixelfxHeroCacheStats();
    assert.ok(
      heroCacheStats.size <= heroCacheStats.maxSize,
      `FRAME_CACHE bounded (${heroCacheStats.size}/${heroCacheStats.maxSize})`
    );
    assert.equal(heroSentinel.colorCanvas.width, 0, "Evicted FRAME_CACHE colorCanvas released (w=0)");
    assert.equal(heroSentinel.colorCanvas.height, 0, "Evicted FRAME_CACHE colorCanvas released (h=0)");
    assert.equal(heroSentinel.lightCanvas.width, 0, "Evicted FRAME_CACHE lightCanvas released (w=0)");
    assert.equal(heroSentinelWhite.width, 0, "Evicted FRAME_CACHE allocated whiteCanvas released (w=0)");

    // NPC_CACHE LRU eviction (160 cap + releaseCanvas)
    assert.equal(MAX_NPC_CACHE, 160, "MAX_NPC_CACHE is 160");
    const npcSentinel = getPa1NpcFrame("elder", 0, 1, 0.31);
    const npcSentinelWhite = npcSentinel.whiteCanvas;
    assert.equal(isCanvasDrawable(npcSentinel.colorCanvas), true);
    assert.equal(isCanvasDrawable(npcSentinelWhite), true);
    // 13 kinds * 4 frames * 2 facings * 2 scales = 208 unique keys (> 160)
    for (const sc of [0.41, 0.51]) {
      for (const kind of ALL_PA1_NPC_KINDS) {
        for (let f = 0; f < 4; f++) {
          getPa1NpcFrame(kind, f, 1, sc);
          getPa1NpcFrame(kind, f, -1, sc);
        }
      }
    }
    const npcCacheStats = getNpcCacheStats();
    assert.equal(npcCacheStats.maxSize, 160);
    assert.ok(npcCacheStats.size <= 160, `NPC_CACHE strictly capped <= 160 (got ${npcCacheStats.size})`);
    assert.equal(npcSentinel.colorCanvas.width, 0, "Evicted NPC_CACHE colorCanvas released (w=0)");
    assert.equal(npcSentinel.colorCanvas.height, 0, "Evicted NPC_CACHE colorCanvas released (h=0)");
    assert.equal(npcSentinel.lightCanvas.width, 0, "Evicted NPC_CACHE lightCanvas released (w=0)");
    assert.equal(npcSentinelWhite.width, 0, "Evicted NPC_CACHE allocated whiteCanvas released (w=0)");

    // Game non-finite _render() recovery + contextlost/contextrestored + quality tier sync
    const listeners = new Map<string, Array<(ev?: unknown) => void>>();
    let renderDrawOps = 0;
    let setTransformCalls = 0;
    const baseMock = makeMockCanvas() as {
      width: number;
      height: number;
      getBoundingClientRect: () => { left: number; top: number; width: number; height: number };
      getContext: () => CanvasRenderingContext2D;
    };
    const baseCtx = baseMock.getContext() as CanvasRenderingContext2D & {
      setTransform?: (...args: number[]) => void;
    };
    const origFillRect = baseCtx.fillRect.bind(baseCtx);
    const origDrawImg = baseCtx.drawImage.bind(baseCtx);
    baseCtx.fillRect = ((...args: Parameters<CanvasRenderingContext2D["fillRect"]>) => {
      renderDrawOps++;
      return origFillRect(...args);
    }) as typeof baseCtx.fillRect;
    baseCtx.drawImage = ((...args: unknown[]) => {
      renderDrawOps++;
      return (origDrawImg as (...a: unknown[]) => void)(...args);
    }) as typeof baseCtx.drawImage;
    baseCtx.setTransform = () => {
      setTransformCalls++;
    };
    const eventCanvas = {
      ...baseMock,
      getContext: () => baseCtx,
      addEventListener: (type: string, fn: (ev?: unknown) => void) => {
        const list = listeners.get(type) ?? [];
        list.push(fn);
        listeners.set(type, list);
      },
    };

    const game = new PixTelOpenWorldGame(eventCanvas as unknown as HTMLCanvasElement, {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    game.startNewGame("prism_knight", false, "StabilityHero", false);

    // Sync quality tier across Game, TileRenderer, and VfxManager
    assert.equal(game.setGraphicsQualityTier("low"), "low");
    assert.equal(game.getGraphicsQualityTier(), "low");
    assert.equal(game.tileRenderer.getQualityTier(), "low");
    assert.equal(game.vfx.getQualityTier(), "low");
    assert.equal(game.setGraphicsQualityTier("high"), "high");
    assert.equal(game.tileRenderer.getQualityTier(), "high");
    assert.equal(game.vfx.getQualityTier(), "high");

    // Non-finite _render() recovery (camX=NaN, camY=Infinity, viewW=NaN, viewH=-20, time=NaN, shake=NaN)
    const gPriv = game as unknown as {
      camX: number;
      camY: number;
      viewW: number;
      viewH: number;
      time: number;
      shake: number;
      _render: () => void;
    };
    gPriv.camX = Number.NaN;
    gPriv.camY = Number.POSITIVE_INFINITY;
    gPriv.viewW = Number.NaN;
    gPriv.viewH = -20;
    gPriv.time = Number.NaN;
    gPriv.shake = Number.NaN;
    gPriv._render();
    assert.ok(Number.isFinite(gPriv.camX), "_render() recovers NaN camX");
    assert.ok(Number.isFinite(gPriv.camY), "_render() recovers Infinity camY");
    assert.ok(Number.isFinite(gPriv.viewW) && gPriv.viewW > 0, "_render() recovers NaN viewW");
    assert.ok(Number.isFinite(gPriv.viewH) && gPriv.viewH > 0, "_render() recovers negative viewH");
    assert.ok(Number.isFinite(gPriv.time), "_render() recovers NaN time");
    assert.equal(gPriv.shake, 0, "_render() recovers NaN shake");

    // contextlost / contextrestored
    const lostHandlers = listeners.get("contextlost") ?? [];
    const restoredHandlers = listeners.get("contextrestored") ?? [];
    assert.ok(lostHandlers.length >= 1, "Game binds contextlost listener");
    assert.ok(restoredHandlers.length >= 1, "Game binds contextrestored listener");

    game.vfx.spawnLive("pixtel/color-wave", { x: game.player.x, y: game.player.y, maxLife: 2 });
    game.colorSys.dirtyMapPixels = false;
    let prevented = false;
    for (const fn of lostHandlers) {
      fn({
        preventDefault: () => {
          prevented = true;
        },
      });
    }
    assert.equal(prevented, true, "contextlost calls preventDefault()");
    renderDrawOps = 0;
    gPriv._render();
    assert.equal(renderDrawOps, 0, "_render() cleanly skips drawing while context is lost");

    for (const fn of restoredHandlers) fn({});
    assert.ok(setTransformCalls >= 1, "contextrestored resets transform");
    assert.equal(game.colorSys.dirtyMapPixels, true, "contextrestored marks minimap dirty for re-blit");
    assert.equal(game.vfx.liveCount, 0, "contextrestored clears transient live FX");
    renderDrawOps = 0;
    gPriv._render();
    assert.ok(renderDrawOps > 0, "_render() resumes cleanly after contextrestored");

    // Pre-game releaseLoginSceneOffscreenCaches() & releaseCreateSceneOffscreenCaches()
    const makeSceneCanvas = (): HTMLCanvasElement => {
      const c = makeMockCanvas() as {
        width: number;
        height: number;
        getContext: () => CanvasRenderingContext2D;
      };
      const ctx = c.getContext() as CanvasRenderingContext2D & {
        setTransform?: (...args: number[]) => void;
        createPattern?: () => CanvasPattern | null;
        createLinearGradient?: () => { addColorStop: () => void };
        createRadialGradient?: () => { addColorStop: () => void };
        rect?: () => void;
        clip?: () => void;
      };
      ctx.setTransform ??= () => {};
      ctx.createPattern ??= () => null;
      ctx.createLinearGradient ??= () => ({ addColorStop: () => {} });
      ctx.createRadialGradient ??= () => ({ addColorStop: () => {} });
      ctx.rect ??= () => {};
      ctx.clip ??= () => {};
      c.getContext = () => ctx;
      return c as unknown as HTMLCanvasElement;
    };
    const loginCanvas = makeSceneCanvas();
    const createCanvas = makeSceneCanvas();
    const loginScene = new LoginSceneRenderer(loginCanvas);
    const createScene = new CreateSceneRenderer(createCanvas);
    try {
      assert.equal(loginCanvas.width, 960);
      assert.equal(loginCanvas.height, 540);
      assert.equal(createCanvas.width, 480);
      assert.equal(createCanvas.height, 270);

      releaseLoginSceneOffscreenCaches();
      releaseCreateSceneOffscreenCaches();
      assert.equal(loginCanvas.width, 0, "releaseLoginSceneOffscreenCaches releases main canvas width");
      assert.equal(loginCanvas.height, 0, "releaseLoginSceneOffscreenCaches releases main canvas height");
      assert.equal(createCanvas.width, 0, "releaseCreateSceneOffscreenCaches releases main canvas width");
      assert.equal(createCanvas.height, 0, "releaseCreateSceneOffscreenCaches releases main canvas height");

      // Lazy rebuild on subsequent render()
      loginScene.render(0.016);
      createScene.render();
      assert.equal(loginCanvas.width, 960, "LoginSceneRenderer lazily rebuilds after VRAM release");
      assert.equal(loginCanvas.height, 540);
      assert.equal(createCanvas.width, 480, "CreateSceneRenderer lazily rebuilds after VRAM release");
      assert.equal(createCanvas.height, 270);
    } finally {
      loginScene.dispose();
      createScene.dispose();
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Ultra-HD Entity & Weapon Coverage (13 NPCs, rig.js, Weapons, Enemies/Bosses)
  // ---------------------------------------------------------------------------
  {
    // 3a. All 13/13 NPCs unified onto PA1 with lazy white/bleached & non-null canvases
    assert.equal(ALL_PA1_NPC_KINDS.length, 13, "ALL_PA1_NPC_KINDS lists all 13 NPC kinds");
    assert.equal(ALL_NPCS.length, 13, "ALL_NPCS catalog has all 13 NPCs");
    assert.equal(npcIdToPa1Kind("unknown_ghost_npc"), null);

    const mappedKinds = new Set<string>();
    for (const npc of ALL_NPCS) {
      assert.equal(isPa1Npc(npc.id), true, `NPC ${npc.id} is unified onto PA1`);
      const kind = npcIdToPa1Kind(npc.id);
      assert.ok(kind !== null, `npcIdToPa1Kind(${npc.id}) resolves cleanly`);
      mappedKinds.add(kind!);
    }
    assert.equal(mappedKinds.size, 13, "All 13 ALL_NPCS map bijectively onto all 13 PA1 kinds");

    for (const kind of ALL_PA1_NPC_KINDS) {
      const spr = getPa1NpcFrame(kind, 0, 1, 0.71);
      assert.ok(spr.colorCanvas && isCanvasDrawable(spr.colorCanvas), `${kind}: non-null drawable colorCanvas`);
      assert.ok(spr.lightCanvas && isCanvasDrawable(spr.lightCanvas), `${kind}: non-null drawable lightCanvas`);
      assert.equal(spr.hasWhiteCanvas?.(), false, `${kind}: whiteCanvas stays lazy before demand`);
      assert.equal(spr.hasBleachedCanvas?.(), false, `${kind}: bleachedCanvas stays lazy before demand`);
      assert.equal(spr.hasHoverCanvas?.(), false, `${kind}: hoverCanvas stays lazy before demand`);

      assert.ok(spr.whiteCanvas && isCanvasDrawable(spr.whiteCanvas), `${kind}: lazy whiteCanvas materializes`);
      assert.ok(
        spr.bleachedCanvas && isCanvasDrawable(spr.bleachedCanvas),
        `${kind}: lazy bleachedCanvas materializes`
      );
      assert.ok(spr.hoverCanvas && isCanvasDrawable(spr.hoverCanvas), `${kind}: lazy hoverCanvas materializes`);
      assert.equal(spr.hasWhiteCanvas?.(), true);
      assert.equal(spr.hasBleachedCanvas?.(), true);
      assert.equal(spr.hasHoverCanvas?.(), true);
    }

    // 3b. rig.js bounds safety (extreme pose / NaN / scale clamp, 0 crash)
    const extremeSpr = posedStyledTyped(
      { ...READY, fx: 9999, fy: -9999, bx: -9999, by: 9999, lean: 500, crouch: -500, sa: 100 },
      {},
      1
    );
    assert.ok(Number.isFinite(extremeSpr.n) && extremeSpr.n >= 0, "Extreme pose renders without crash");

    const nanSpr = posedStyledTyped(
      { ...READY, fx: Number.NaN, fy: Number.NaN, lean: Number.NaN, crouch: Number.NaN, yaw: Number.NaN },
      {},
      1
    );
    assert.ok(Number.isFinite(nanSpr.n) && nanSpr.n >= 0, "NaN pose renders without crash");

    for (const badScale of [0, -5, Number.NaN, Number.POSITIVE_INFINITY, 40]) {
      const sOut = posedStyledTyped(READY, {}, badScale);
      assert.ok(sOut.n > 0, `rig.js clamps scale=${String(badScale)} safely without crash`);
    }

    // 3c. All 7 armorShapes distinct
    const armorShapes: readonly NonNullable<PixelfxPosedTheme["armorShape"]>[] = [
      "tunic",
      "mail",
      "leather",
      "mantle",
      "plate",
      "aegis",
      "robe",
    ];
    const armorGrids = armorShapes.map((armorShape) => ({
      armorShape,
      grid: rasterizePosedToGrid(posedStyledTyped(READY, { armorShape }, 1)),
    }));
    for (let i = 0; i < armorGrids.length; i++) {
      for (let j = i + 1; j < armorGrids.length; j++) {
        const diff = diffUint32Buffers(armorGrids[i]!.grid, armorGrids[j]!.grid);
        assert.ok(
          diff > 0,
          `armorShape ${armorGrids[i]!.armorShape} vs ${armorGrids[j]!.armorShape} visually distinct (${diff}px)`
        );
      }
    }

    // 3d. All 8 Ranger weapon silhouettes distinct
    const rangerWeaponIds = [
      "wpn_oak_shortbow",
      "wpn_emerald_recurve",
      "wpn_scout_light_crossbow",
      "wpn_frost_longbow",
      "wpn_volt_repeating_crossbow",
      "wpn_blaze_elem_bow",
      "wpn_amber_heavy_crossbow",
      "wpn_deadeye_crossbow",
    ] as const;
    const seenRangerSubtypes = new Set<string>();
    const rangerBakes = rangerWeaponIds.map((defId) => {
      const def = ITEMS[defId];
      assert.ok(def && def.rangerSpec?.subtype, `Ranger weapon ${defId} exists with rangerSpec.subtype`);
      seenRangerSubtypes.add(def.rangerSpec!.subtype!);
      const eq: Partial<Record<EquipSlot, ItemInstance>> = {
        weapon: { uid: `r8_${defId}`, defId, qty: 1, enhanceLevel: 0 },
      };
      return {
        defId,
        subtype: def.rangerSpec!.subtype!,
        pixels: getOrBakePixelfxHero("chroma_ranger", eq, "idle", 0, 1, "right", 1.0).actor.pixels,
      };
    });
    assert.equal(seenRangerSubtypes.size, 8, "All 8 Ranger weapon subtypes covered");
    for (let i = 0; i < rangerBakes.length; i++) {
      for (let j = i + 1; j < rangerBakes.length; j++) {
        const diff = diffUint32Buffers(rangerBakes[i]!.pixels, rangerBakes[j]!.pixels);
        assert.ok(
          diff > 0,
          `Ranger weapon ${rangerBakes[i]!.subtype} vs ${rangerBakes[j]!.subtype} distinct (${diff}px)`
        );
      }
    }

    // 3e. innateElement & cursed weapon rendering
    const amberFury = getOrBakePixelfxHero(
      "prism_knight",
      { weapon: { uid: "inn_fire", defId: "wpn_amber_fury", qty: 1, enhanceLevel: 0 } },
      "idle",
      0,
      1,
      "right",
      0.92
    );
    const quartzReaver = getOrBakePixelfxHero(
      "prism_knight",
      { weapon: { uid: "inn_ice", defId: "wpn_quartz_reaver", qty: 1, enhanceLevel: 0 } },
      "idle",
      0,
      1,
      "right",
      0.92
    );
    const innateDiff = diffUint32Buffers(amberFury.actor.pixels, quartzReaver.actor.pixels);
    assert.ok(
      innateDiff > 40,
      `innateElement fire (wpn_amber_fury) vs ice (wpn_quartz_reaver) renders distinct colors (${innateDiff}px)`
    );

    const cursedWeaponPairs: ReadonlyArray<[ClassId, string]> = [
      ["prism_knight", "ga_wpn_k_t4_cursedblood"],
      ["chroma_mage", "ga_wpn_m_t4_cursedcodex"],
      ["bit_rogue", "ga_wpn_r_t4_cursedscythe"],
      ["pixel_tinker", "ga_wpn_t_t4_cursedreactor"],
      ["chroma_ranger", "ga_wpn_x_t4_cursedarbalest"],
    ];
    for (const [cid, wId] of cursedWeaponPairs) {
      assert.equal(ITEMS[wId]?.rarity, "cursed", `${wId} is cursed rarity`);
      const cursedBake = getOrBakePixelfxHero(
        cid,
        { weapon: { uid: `c_${wId}`, defId: wId, qty: 1, enhanceLevel: 0 } },
        "idle",
        0,
        1,
        "right",
        0.92
      );
      const bareBake = getOrBakePixelfxHero(cid, {}, "idle", 0, 1, "right", 0.92);
      assert.equal(isCanvasDrawable(cursedBake.colorCanvas), true);
      assert.equal(isCanvasDrawable(cursedBake.lightCanvas), true);
      assert.ok(
        diffUint32Buffers(cursedBake.actor.pixels, bareBake.actor.pixels) > 30,
        `Cursed weapon ${wId} renders distinct pixels on ${cid}`
      );
    }

    // 3f. UI rigScale=1.5 120x104 tier with 0 top clipping
    for (const c of CLASSES) {
      const uiBake = getOrBakePixelfxHero(
        c.id,
        getClassShowcaseEquipment(c.id),
        "idle",
        0,
        1,
        "right",
        1.5
      );
      assert.equal(uiBake.w, 120, `${c.id} UI rigScale=1.5 uses 120px wide tier`);
      assert.equal(uiBake.h, 104, `${c.id} UI rigScale=1.5 uses 104px tall tier`);
      assert.equal(uiBake.anchorX, 60);
      assert.equal(uiBake.anchorY, 86);
      let topRowOpaque = 0;
      for (let x = 0; x < uiBake.w; x++) {
        if ((uiBake.actor.pixels[x] >>> 24) > 0) topRowOpaque++;
      }
      assert.equal(topRowOpaque, 0, `${c.id} UI rigScale=1.5 has 0 top-row clipping`);
    }

    // 3g. lighterSwitchCount === 1 with cursed +5 weapon, smear arc, set aura & class sigils
    let heroLighterSwitches = 0;
    let curHeroComp = "source-over";
    const heroSpyCtx = (makeMockCanvas() as HTMLCanvasElement).getContext("2d")!;
    Object.defineProperty(heroSpyCtx, "globalCompositeOperation", {
      get() {
        return curHeroComp;
      },
      set(v: string) {
        if (v === "lighter" && curHeroComp !== "lighter") heroLighterSwitches++;
        curHeroComp = v;
      },
      configurable: true,
    });
    drawPixelfxHero(heroSpyCtx, {
      classId: "prism_knight",
      equipment: {
        ...getClassShowcaseEquipment("prism_knight"),
        weapon: { uid: "cursed_5", defId: "ga_wpn_k_t4_cursedblood", qty: 1, enhanceLevel: 5 },
      },
      x: 120,
      y: 120,
      walkFrame: 0,
      facing: 1,
      animState: "attack",
      attackKind: "cleave",
      attackProgress: 0.45,
      setAuraColor: "#c084fc",
      prismStacks: 5,
      time: 0.5,
    });
    assert.equal(
      heroLighterSwitches,
      1,
      `Hero render merges weapon sheen, smear & aura into exactly 1 'lighter' switch (got ${heroLighterSwitches})`
    );

    // 3h. Enemy/Boss rebake integrity & enemyAtlas bossPhase + NaN resilience
    const meta = codixelEnemiesMeta as {
      frames: Record<string, { x: number; y: number; w: number; h: number; anchorY: number }>;
      monsters: Record<string, { w: number; h: number; floating: boolean }>;
      rigFrames: Record<string, { x: number; y: number; w: number; h: number; anchorY: number }>;
      rigMonsters: Record<string, { w: number; h: number; floating: boolean }>;
    };
    assert.equal(Object.keys(meta.frames).length, 370, "codixel-enemies.json has exact 370 frames");
    assert.equal(Object.keys(meta.rigFrames).length, 280, "codixel-enemies.json has exact 280 rigFrames");
    assert.equal(Object.keys(meta.rigMonsters).length, 27, "codixel-enemies.json has exact 27 rigMonsters species");
    assert.equal(Object.keys(meta.monsters).length, 23, "codixel-enemies.json has exact 23 monsters");
    for (const [key, f] of [...Object.entries(meta.frames), ...Object.entries(meta.rigFrames)]) {
      assert.ok(f.w > 0 && f.h > 0, `Frame ${key} has positive dimensions`);
      assert.equal(f.anchorY, f.h, `Frame ${key} anchorY === h`);
    }
    assert.equal(getEnemyRenderPerfStats().perInstanceCanvasCount, 0, "perInstanceCanvasCount === 0");

    // Exercise enemyAtlas onerror recovery, onload, bossPhase 1/2/3 & NaN resilience
    const origImage = (globalThis as unknown as { Image?: unknown }).Image;
    try {
      let simulateFail = true;
      class MockAtlasImage {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        complete = false;
        naturalWidth = 0;
        naturalHeight = 0;
        width = 0;
        height = 0;
        set src(_v: string) {
          if (simulateFail) {
            this.onerror?.();
          } else {
            this.complete = true;
            this.naturalWidth = 860;
            this.naturalHeight = 2382;
            this.width = 860;
            this.height = 2382;
            this.onload?.();
          }
        }
      }
      (globalThis as unknown as { Image?: unknown }).Image = MockAtlasImage;

      const enemyCtx = (makeMockCanvas() as HTMLCanvasElement).getContext("2d")!;
      let enemyFillRects = 0;
      enemyCtx.fillRect = (() => {
        enemyFillRects++;
      }) as typeof enemyCtx.fillRect;

      const baseBossOpts = {
        defId: "boss_xing_warden",
        uid: 77,
        x: 120,
        y: 120,
        facingDir: "down" as const,
        animKind: "idle" as const,
        animProgress: 0,
        animAngle: 0,
        walkTime: 0,
        isMoving: false,
        isBoss: true,
        hitFlash: false,
        guardTime: 0,
        dashTime: 0,
        dashVx: 0,
        dashVy: 0,
        time: 1.2,
        skipShadow: true,
        skipLightPass: false,
      };

      // onerror recovery leaves atlas safely unloaded and retries cleanly on next call
      assert.equal(drawCodixelEnemy(enemyCtx, baseBossOpts), false, "Failed atlas load degrades gracefully");
      simulateFail = false;

      // NaN coordinates bail cleanly
      assert.equal(
        drawCodixelEnemy(enemyCtx, { ...baseBossOpts, x: Number.NaN, y: 120 }),
        false,
        "drawCodixelEnemy rejects NaN x cleanly"
      );

      // Finite position + NaN animation parameters render safely without throwing
      assert.equal(
        drawCodixelEnemy(enemyCtx, {
          ...baseBossOpts,
          animProgress: Number.NaN,
          animAngle: Number.NaN,
          walkTime: Number.NaN,
          time: Number.NaN,
          dashTime: 0.2,
          dashVx: Number.NaN,
          dashVy: Number.NaN,
          bleachShieldPct: 0.4,
          staggered: true,
        }),
        true,
        "drawCodixelEnemy survives NaN anim/dash parameters"
      );

      // Boss Phase 1 vs Phase 2 vs Phase 3 elemental aura motes
      enemyFillRects = 0;
      assert.equal(drawCodixelEnemy(enemyCtx, { ...baseBossOpts, bossPhase: 1 }), true);
      const p1Rects = enemyFillRects;

      enemyFillRects = 0;
      assert.equal(drawCodixelEnemy(enemyCtx, { ...baseBossOpts, bossPhase: 2 }), true);
      const p2Rects = enemyFillRects;

      enemyFillRects = 0;
      assert.equal(drawCodixelEnemy(enemyCtx, { ...baseBossOpts, bossPhase: 3 }), true);
      const p3Rects = enemyFillRects;

      assert.ok(p2Rects > p1Rects, `bossPhase=2 emits elemental aura motes (${p2Rects} > ${p1Rects})`);
      assert.ok(p3Rects > p2Rects, `bossPhase=3 intensifies aura motes (${p3Rects} > ${p2Rects})`);
      assert.equal(getEnemyRenderPerfStats().perInstanceCanvasCount, 0);
    } finally {
      if (origImage === undefined) delete (globalThis as unknown as { Image?: unknown }).Image;
      else (globalThis as unknown as { Image?: unknown }).Image = origImage;
    }
  }

  // ---------------------------------------------------------------------------
  // 4. World, Props, Class Altar & Code Invariants
  // ---------------------------------------------------------------------------
  {
    sprites.init();
    const world = new WorldMap();
    const colorSys = new ColorRestorationSystem();
    const tileRenderer = new TileRenderer();

    // 4a. TileRenderer Pass 1 grounds contract + Pass 4 quality tiers
    const firstDraws: unknown[] = [];
    let pass4RectsHigh = 0;
    let pass4RectsLow = 0;

    // Pick a small 6x6 restored water/ground patch in meadow (no walls) to isolate Pass 4 micro-overlays
    const testTx = 30;
    const testTy = 30;
    for (let dy = 0; dy < 6; dy++) {
      for (let dx = 0; dx < 6; dx++) {
        const idx = (testTy + dy) * 160 + (testTx + dx);
        world.tiles[idx] = dy < 3 ? TileKind.Water : TileKind.Ground;
        colorSys.restoredGrid[idx] = 1;
      }
    }

    const tileCtxHigh = (makeMockCanvas() as HTMLCanvasElement).getContext("2d")!;
    tileCtxHigh.drawImage = ((img: CanvasImageSource) => {
      firstDraws.push(img);
    }) as typeof tileCtxHigh.drawImage;
    tileCtxHigh.fillRect = (() => {
      pass4RectsHigh++;
    }) as typeof tileCtxHigh.fillRect;

    tileRenderer.setQualityTier("high");
    assert.equal(tileRenderer.getQualityTier(), "high");
    tileRenderer.drawVisibleGround(
      tileCtxHigh,
      world,
      colorSys,
      testTx * TILE_SIZE,
      testTy * TILE_SIZE,
      5 * TILE_SIZE,
      5 * TILE_SIZE,
      1.25
    );
    const patchBiome = world.biomes[testTy * 160 + testTx];
    const allGroundCanvases = [
      ...sprites.tilesRestored[patchBiome].grounds,
      ...sprites.tilesBleached[patchBiome].grounds,
    ];
    assert.ok(
      allGroundCanvases.includes(firstDraws[0] as HTMLCanvasElement),
      "TileRenderer Pass 1 first drawImage directly draws set.grounds[vIdx]"
    );
    assert.ok(pass4RectsHigh > 0, `TileRenderer Pass 4 emits animated micro-overlays on 'high' (${pass4RectsHigh})`);

    const tileCtxLow = (makeMockCanvas() as HTMLCanvasElement).getContext("2d")!;
    tileCtxLow.fillRect = (() => {
      pass4RectsLow++;
    }) as typeof tileCtxLow.fillRect;
    tileRenderer.setQualityTier("low");
    assert.equal(tileRenderer.getQualityTier(), "low");
    tileRenderer.drawVisibleGround(
      tileCtxLow,
      world,
      colorSys,
      testTx * TILE_SIZE,
      testTy * TILE_SIZE,
      5 * TILE_SIZE,
      5 * TILE_SIZE,
      1.25
    );
    assert.equal(pass4RectsLow, 0, "TileRenderer Pass 4 disables animated micro-overlays on 'low'");
    tileRenderer.setQualityTier("medium");
    assert.equal(tileRenderer.getQualityTier(), "medium");

    // 4b. portalModels / pillarModels / npcModels lightBatch (0 inline "lighter" flips)
    let inlineLighterFlips = 0;
    let curWorldComp = "source-over";
    const worldSpyCtx = (makeMockCanvas() as HTMLCanvasElement).getContext("2d")!;
    Object.defineProperty(worldSpyCtx, "globalCompositeOperation", {
      get() {
        return curWorldComp;
      },
      set(v: string) {
        if (v === "lighter" && curWorldComp !== "lighter") inlineLighterFlips++;
        curWorldComp = v;
      },
      configurable: true,
    });
    const pushedLights: Array<{ img: HTMLCanvasElement; dx: number; dy: number; alpha: number }> = [];
    const batchCollector: LightDrawCollector = {
      push: (img, dx, dy, alpha) => {
        pushedLights.push({ img, dx, dy, alpha });
      },
    };

    drawPa1Portal(worldSpyCtx, {
      x: 100,
      y: 100,
      toMapId: "meadow",
      locked: false,
      time: 1.5,
      lightBatch: batchCollector,
    });
    drawPa1Waypoint(worldSpyCtx, {
      x: 140,
      y: 100,
      theme: "quartz",
      unlocked: true,
      time: 1.5,
      lightBatch: batchCollector,
    });
    drawPa1ArenaTotem(worldSpyCtx, {
      x: 180,
      y: 100,
      element: "fire",
      lit: true,
      time: 1.5,
      lightBatch: batchCollector,
    });
    drawPa1Npc(worldSpyCtx, "elder", {
      x: 220,
      y: 100,
      time: 1.5,
      lightBatch: batchCollector,
    });
    assert.equal(
      inlineLighterFlips,
      0,
      `portalModels/pillarModels/npcModels produce 0 inline 'lighter' flips with lightBatch (got ${inlineLighterFlips})`
    );
    assert.equal(pushedLights.length, 4, "All 4 batched landmark/NPC draws pushed light canvases into lightBatch");

    // 4c. WorldMap.getVisibleProps scratch reuse
    const propsA = world.getVisibleProps(40 * TILE_SIZE, 40 * TILE_SIZE, 480, 270);
    const propsB = world.getVisibleProps(70 * TILE_SIZE, 70 * TILE_SIZE, 480, 270);
    assert.strictEqual(propsA, propsB, "WorldMap.getVisibleProps reuses _visiblePropsScratch array");
    const propsNaN = world.getVisibleProps(Number.NaN, 0, 480, 270);
    assert.strictEqual(propsNaN, propsA, "WorldMap.getVisibleProps still returns scratch array on NaN");
    assert.equal(propsNaN.length, 0, "WorldMap.getVisibleProps returns empty scratch on NaN camera");

    // 4d. ClassAltar 5th Ranger emerald gem (#38e89e)
    const capturedAltarImages: Array<{ w: number; h: number; pixels: Uint32Array }> = [];
    const docRef = globalThis.document as unknown as { createElement: (tag: string) => unknown };
    const origCreateElement = docRef.createElement;
    try {
      docRef.createElement = (tag: string) => {
        const cv = origCreateElement.call(docRef, tag) as {
          width: number;
          height: number;
          getContext: () => CanvasRenderingContext2D;
        };
        const origGetCtx = cv.getContext.bind(cv);
        cv.getContext = () => {
          const c = origGetCtx();
          const origPut = c.putImageData.bind(c);
          c.putImageData = ((img: ImageData, dx: number, dy: number) => {
            if (cv.width === 40 && cv.height === 46 && img?.data?.buffer) {
              capturedAltarImages.push({
                w: cv.width,
                h: cv.height,
                pixels: new Uint32Array(img.data.buffer).slice(),
              });
            }
            return origPut(img, dx, dy);
          }) as typeof c.putImageData;
          return c;
        };
        return cv;
      };
      const altarFrame3 = getPa1ClassAltarFrame(3);
      assert.equal(altarFrame3.w, 40);
      assert.equal(altarFrame3.h, 46);
    } finally {
      docRef.createElement = origCreateElement;
    }

    const emeraldU32 = hexToU32("#38e89e");
    if (capturedAltarImages.length > 0) {
      const altarColorPx = capturedAltarImages[0]!.pixels;
      // 5th Class Ranger Emerald Socket at [20, 41] -> pixel (20, 40)
      assert.equal(
        altarColorPx[40 * 40 + 20],
        emeraldU32,
        "ClassAltar embeds 5th Ranger emerald gem (#38e89e) at dais socket (20, 40)"
      );
    }

    // Verify drawPa1ClassAltar renders all 5 class orbiting motes including Ranger emerald #38e89e
    const altarFillColors = new Set<string>();
    const altarSpyCtx = (makeMockCanvas() as HTMLCanvasElement).getContext("2d")!;
    let altarCurFill: string | CanvasGradient | CanvasPattern = "";
    Object.defineProperty(altarSpyCtx, "fillStyle", {
      get() {
        return altarCurFill;
      },
      set(v: string | CanvasGradient | CanvasPattern) {
        altarCurFill = v;
        if (typeof v === "string") altarFillColors.add(v.toLowerCase());
      },
      configurable: true,
    });
    drawPa1ClassAltar(altarSpyCtx, { x: 160, y: 120, time: 0.75, lightBatch: batchCollector });
    for (const col of ["#ff6644", "#38e89e", "#60a5fa", "#c084fc", "#ffe066"]) {
      assert.ok(altarFillColors.has(col), `ClassAltar draws 5-class orbiting mote color ${col}`);
    }

    // 4e. Static Guards — src/game.ts 100% CRLF & 0 Math.hypot( across 8 hot graphics/engine files
    const gameSrc = fs.readFileSync(path.resolve("src/game.ts"), "utf8");
    const crlfCount = (gameSrc.match(/\r\n/g) ?? []).length;
    const lfOnlyCount = (gameSrc.replace(/\r\n/g, "").match(/\n/g) ?? []).length;
    assert.ok(crlfCount > 10000, `src/game.ts has CRLF endings (${crlfCount} lines)`);
    assert.equal(lfOnlyCount, 0, `src/game.ts must remain 100% CRLF (found ${lfOnlyCount} LF-only lines)`);

    const noHypotFiles = [
      "src/game.ts",
      "src/systems/combat.ts",
      "src/graphics/pixelfxHeroModels.ts",
      "src/graphics/npcModels.ts",
      "src/graphics/enemyAtlas.ts",
      "src/graphics/worldSprites.ts",
      "src/graphics/tileRenderer.ts",
      "src/graphics/worldAtmosphere.ts",
    ] as const;
    for (const relPath of noHypotFiles) {
      const content = fs.readFileSync(path.resolve(relPath), "utf8");
      const matches = content.match(/\bMath\.hypot\(/g) ?? [];
      assert.equal(matches.length, 0, `${relPath} must have 0 Math.hypot( calls (found ${matches.length})`);
    }

    // 4f. Un-premultiplied lightCanvas Zero-Black-Halo + Inventory Armor Slot & Framing Regressions
    const capturedByCanvas = new WeakMap<object, Uint32Array>();
    const assertZeroBlackHaloLight = (buf: Uint32Array | undefined, label: string) => {
      assert.ok(buf && buf.length > 0, `${label}: captured lightCanvas ImageData`);
      let litCount = 0;
      let semiTransparentCount = 0;
      let opaqueNearBlackCount = 0;
      for (let i = 0; i < buf!.length; i++) {
        const px = buf![i];
        const a = px >>> 24;
        const r = px & 255;
        const g = (px >>> 8) & 255;
        const b = (px >>> 16) & 255;
        const maxRgb = r > g ? (r > b ? r : b) : g > b ? g : b;
        if (a === 0) {
          assert.equal(px, 0, `${label}: transparent light pixel must be 0x00000000`);
        } else {
          litCount++;
          if (a < 255) semiTransparentCount++;
          if (a === 255 && maxRgb < 200) opaqueNearBlackCount++;
          assert.equal(
            maxRgb,
            255,
            `${label}: lit light pixel must be un-premultiplied (maxRgb=255 so premul peak === a=${a}, got rgb=(${r},${g},${b}))`
          );
        }
      }
      assert.equal(opaqueNearBlackCount, 0, `${label}: 0 opaque near-black halo pixels`);
      assert.ok(litCount > 0, `${label}: lightCanvas contains active glow pixels (${litCount})`);
      assert.ok(
        semiTransparentCount > 0,
        `${label}: lightCanvas fades smoothly with semi-transparent rim alpha (${semiTransparentCount})`
      );
    };

    const docHalo = globalThis.document as unknown as { createElement: (tag: string) => unknown };
    const origHaloCreate = docHalo.createElement;
    const fxStagingLightBufs: Uint32Array[] = [];
    let captureFxStaging = false;
    try {
      docHalo.createElement = (tag: string) => {
        const cv = origHaloCreate.call(docHalo, tag) as {
          width: number;
          height: number;
          getContext: () => CanvasRenderingContext2D;
        };
        if (tag === "canvas" && cv && typeof cv.getContext === "function") {
          const origGetCtx = cv.getContext.bind(cv);
          cv.getContext = () => {
            const c = origGetCtx();
            if (c && typeof c.putImageData === "function") {
              const origPut = c.putImageData.bind(c);
              c.putImageData = ((img: ImageData, dx: number, dy: number) => {
                if (img?.data?.buffer) {
                  const snap = new Uint32Array(img.data.buffer).slice();
                  capturedByCanvas.set(cv, snap);
                  if (captureFxStaging) fxStagingLightBufs.push(snap);
                }
                return origPut(img, dx, dy);
              }) as typeof c.putImageData;
            }
            return c;
          };
        }
        return cv;
      };

      // Hero lightCanvas across all 5 classes + cursed weapons (fresh rigScale=1.47 bypasses cache)
      for (const c of CLASSES) {
        const hBake = getOrBakePixelfxHero(c.id, getClassShowcaseEquipment(c.id), "idle", 0, 1, "down", 1.47);
        assertZeroBlackHaloLight(capturedByCanvas.get(hBake.lightCanvas), `Hero showcase ${c.id}`);
      }
      const cursedKnightLight = getOrBakePixelfxHero(
        "prism_knight",
        {
          weapon: { uid: "hl_k", defId: "ga_wpn_k_t4_cursedblood", qty: 1, enhanceLevel: 5 },
          helmet: { uid: "hl_h", defId: "hm_eclipse_crown", qty: 1, enhanceLevel: 5 },
        },
        "idle",
        0,
        1,
        "down",
        1.47
      );
      assertZeroBlackHaloLight(capturedByCanvas.get(cursedKnightLight.lightCanvas), "Hero cursedblood +5");

      // NPC lightCanvas for Kael (forge), Veyra (gatekeeper), Rowan (scout), Elian (elder)
      for (const kind of ["forge", "gatekeeper", "scout", "elder"] as const) {
        const npcBake = getPa1NpcFrame(kind, 0, 1, 0.79);
        assertZeroBlackHaloLight(capturedByCanvas.get(npcBake.lightCanvas), `PA1 NPC ${kind}`);
      }

      // World interactables & props lightCanvas (uncached frame indices bypass prior test caches)
      const portalBake = getPa1PortalFrame("volcano", "open", 3);
      assertZeroBlackHaloLight(capturedByCanvas.get(portalBake.lightCanvas), "PA1 Portal");
      const chestBake = getPa1ChestFrame("legendary", "unlocked", 3);
      assertZeroBlackHaloLight(capturedByCanvas.get(chestBake.lightCanvas), "PA1 Chest");
      const wpBake = getPa1WaypointFrame("amber", "activated", 3);
      assertZeroBlackHaloLight(capturedByCanvas.get(wpBake.lightCanvas), "PA1 Waypoint");
      const trialBake = getPa1TrialFrame("active", true, 1);
      assertZeroBlackHaloLight(capturedByCanvas.get(trialBake.lightCanvas), "PA1 Trial (envInteractableModels)");

      // FxAtlas staging light buffer un-premultiplication check
      const haloAtlas = new FxAtlas(4);
      captureFxStaging = true;
      haloAtlas.get("halo-check", PIXELFX_MODS["impacts/hit-spark"]!, { fps: 12 });
      captureFxStaging = false;
      haloAtlas.clear();
      // Every second putImageData during FxAtlas._bake is the light staging buffer
      const fxLightSnaps = fxStagingLightBufs.filter((_, idx) => idx % 2 === 1);
      assert.ok(fxLightSnaps.length > 0, "FxAtlas captured staging light buffers");
      const fxNonEmpty = fxLightSnaps.find((buf) => buf.some((px) => (px >>> 24) > 0));
      assertZeroBlackHaloLight(fxNonEmpty, "FxAtlas lightCanvas");
    } finally {
      docHalo.createElement = origHaloCreate;
    }

    // InventoryModal.ts static + functional regression guard for RIGHT_EQUIP_SLOTS armor slot & #inv-hero-canvas framing
    const invSrc = fs.readFileSync(path.resolve("src/ui/InventoryModal.ts"), "utf8");
    assert.equal(
      /RIGHT_EQUIP_SLOTS\.map\(\(m\)\s*=>\s*renderEquipTile\(m,\s*accItem/.test(invSrc),
      false,
      "InventoryModal.ts must NOT check accItem for all RIGHT_EQUIP_SLOTS (armor bug)"
    );

    const origInvDoc = globalThis.document;
    try {
      const invDom = new Map<string, Record<string, unknown>>();
      const heroDrawCalls: Array<{ img: unknown; dx: number; dy: number; dw: number; dh: number }> = [];
      const mkInvEl = (id: string): Record<string, unknown> => {
        const cls = new Set<string>();
        const ctx = {
          imageSmoothingEnabled: false,
          fillStyle: "",
          globalCompositeOperation: "source-over",
          globalAlpha: 1,
          clearRect() {},
          fillRect() {},
          save() {},
          restore() {},
          createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
          putImageData() {},
          drawImage(img: unknown, dx: number, dy: number, dw?: number, dh?: number) {
            if (id === "inv-hero-canvas" && dw !== undefined && dh !== undefined) {
              heroDrawCalls.push({ img, dx, dy, dw, dh });
            }
          },
        };
        const el: Record<string, unknown> = {
          id,
          width: id === "inv-hero-canvas" ? 144 : 44,
          height: id === "inv-hero-canvas" ? 176 : 44,
          innerHTML: "",
          textContent: "",
          disabled: false,
          title: "",
          value: "",
          dataset: {},
          style: {},
          classList: {
            add: (...xs: string[]) => xs.forEach((x) => cls.add(x)),
            remove: (...xs: string[]) => xs.forEach((x) => cls.delete(x)),
            toggle: (x: string, force?: boolean) => {
              if (force === true) {
                cls.add(x);
                return true;
              }
              if (force === false) {
                cls.delete(x);
                return false;
              }
              if (cls.has(x)) {
                cls.delete(x);
                return false;
              }
              cls.add(x);
              return true;
            },
            contains: (x: string) => cls.has(x),
          },
          parentElement: {
            classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
            insertBefore() {},
            appendChild() {},
          },
          addEventListener() {},
          removeEventListener() {},
          setAttribute() {},
          getAttribute: () => null,
          appendChild: (c: unknown) => c,
          insertBefore: (c: unknown) => c,
          insertAdjacentElement: () => null,
          querySelector: () => null,
          querySelectorAll: () => [],
          getBoundingClientRect: () => ({ left: 0, top: 0, right: 144, bottom: 176, width: 144, height: 176 }),
          getContext: () => ctx,
        };
        return el;
      };

      (globalThis as Record<string, unknown>).document = {
        hidden: false,
        documentElement: mkInvEl("html"),
        body: mkInvEl("body"),
        addEventListener() {},
        getElementById: (id: string) => {
          let el = invDom.get(id);
          if (!el) {
            el = mkInvEl(id);
            invDom.set(id, el);
          }
          return el;
        },
        querySelectorAll: () => [],
        createElement: (tag: string) => mkInvEl(tag),
      };

      const invGame = new PixTelOpenWorldGame(makeMockCanvas() as HTMLCanvasElement, {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      });
      invGame.startNewGame("prism_knight", false, "ArmorSlotHero", false);
      invGame.inv.equipment.weapon = { uid: "eq_w", defId: "ga_wpn_k_t4_cursedblood", qty: 1, enhanceLevel: 5 };
      invGame.inv.equipment.helmet = { uid: "eq_h", defId: "hm_eclipse_crown", qty: 1, enhanceLevel: 5 };
      invGame.inv.equipment.armor = { uid: "eq_a", defId: "ga_arm_k_t5", qty: 1, enhanceLevel: 5 };
      invGame.inv.equipment.accessory = { uid: "eq_r", defId: "rng_copper", qty: 1, enhanceLevel: 0 };

      const invUi = new InventoryModalUI(invGame);
      invUi.render();

      const leftHtml = String(invDom.get("inv-equip-left")?.innerHTML ?? "");
      const rightHtml = String(invDom.get("inv-equip-right")?.innerHTML ?? "");
      assert.ok(
        leftHtml.includes('data-equip-slot="weapon"') && leftHtml.includes('data-icon-def="ga_wpn_k_t4_cursedblood"'),
        "InventoryModal left rail renders equipped weapon tile"
      );
      assert.ok(
        leftHtml.includes('data-equip-slot="helmet"') && leftHtml.includes('data-icon-def="hm_eclipse_crown"'),
        "InventoryModal left rail renders equipped helmet tile"
      );
      assert.ok(
        rightHtml.includes('data-equip-slot="armor"') && rightHtml.includes('data-icon-def="ga_arm_k_t5"'),
        "InventoryModal right rail renders equipped armor inside Giáp tile (not empty!)"
      );
      assert.ok(
        rightHtml.includes('data-equip-slot="accessory"') && rightHtml.includes('data-icon-def="rng_copper"'),
        "InventoryModal right rail renders equipped accessory inside Nhẫn tile"
      );

      // Verify #inv-hero-canvas (144x176) fits wide T4/T5 weapons with 0 horizontal & 0 vertical clipping
      const drawPreview = (invUi as unknown as { _drawPreviewFrame: (force?: boolean) => void })._drawPreviewFrame.bind(
        invUi
      );
      const fitChecks: ReadonlyArray<[ClassId, string]> = [
        ["prism_knight", "ga_wpn_k_t4_cursedblood"],
        ["chroma_ranger", "wpn_prism_wind_bow"],
        ["chroma_ranger", "ga_wpn_x_t4_cursedarbalest"],
      ];
      for (const [cid, wDefId] of fitChecks) {
        invGame.player.classId = cid;
        invGame.inv.equipment.weapon = { uid: `fit_${wDefId}`, defId: wDefId, qty: 1, enhanceLevel: 5 };
        for (const facing of [1, -1] as const) {
          (invUi as unknown as { previewFacing: 1 | -1; autoRotate: boolean }).previewFacing = facing;
          (invUi as unknown as { previewFacing: 1 | -1; autoRotate: boolean }).autoRotate = false;
          heroDrawCalls.length = 0;
          drawPreview(true);
          assert.ok(heroDrawCalls.length >= 2, `${cid}:${wDefId} drew color + light hero preview`);
          const colorDraw = heroDrawCalls[0]!;
          const baked = getOrBakePixelfxHero(cid, invGame.inv.equipment, "idle", 0, facing, "down", 1.2, {
            gender: invGame.player.gender,
          });
          const sx = colorDraw.dw / baked.w;
          const sy = colorDraw.dh / baked.h;
          let minX = baked.w, maxX = -1, minY = baked.h, maxY = -1;
          for (let y = 0; y < baked.h; y++) {
            for (let x = 0; x < baked.w; x++) {
              if ((baked.actor.pixels[y * baked.w + x] >>> 24) > 0) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          const drawnL = Math.floor(colorDraw.dx + minX * sx);
          const drawnR = Math.ceil(colorDraw.dx + (maxX + 1) * sx) - 1;
          const drawnT = Math.floor(colorDraw.dy + minY * sy);
          const drawnB = Math.ceil(colorDraw.dy + (maxY + 1) * sy) - 1;
          assert.ok(
            drawnL >= 0 && drawnR <= 143,
            `${cid}:${wDefId} (facing=${facing}) has 0 horizontal clipping on 144px #inv-hero-canvas (got X=[${drawnL}..${drawnR}])`
          );
          assert.ok(
            drawnT >= 0 && drawnB <= 175,
            `${cid}:${wDefId} (facing=${facing}) has 0 vertical clipping on 176px #inv-hero-canvas (got Y=[${drawnT}..${drawnB}])`
          );
        }
      }
    } finally {
      (globalThis as Record<string, unknown>).document = origInvDoc;
    }

    // 4g. Zero-Stall Cinematic Intro & 4-Beat Smoothness Regression Guards (v4.7.1)
    {
      // Guard 1: poison-cloud spread multiplier must stay <= 2 (prevents 5.6s/7.2s single-frame freeze!)
      const vfxMgrSrc = fs.readFileSync(path.resolve("src/vfx/vfxManager.ts"), "utf8");
      const poisonMatch = vfxMgrSrc.match(/"poison-cloud"\s*:\s*\{[^}]*spread\s*:\s*([0-9.]+)/);
      assert.ok(poisonMatch, 'ATLAS_PRESETS["poison-cloud"] defines explicit spread multiplier');
      const poisonSpread = Number(poisonMatch![1]);
      assert.ok(
        Number.isFinite(poisonSpread) && poisonSpread > 0 && poisonSpread <= 2,
        `poison-cloud spread multiplier must be <= 2 (got ${poisonSpread}; >2 causes multi-second bake freeze)`
      );
      // Runtime bake timing sanity check for poison-cloud
      const poisonAtlas = new FxAtlas(4);
      const bakeStart = Date.now();
      const poisonEntry = poisonAtlas.get("poison-cloud-guard", PIXELFX_MODS["nature/poison-cloud"]!, {
        fps: 10,
        options: { spread: poisonSpread, scale: 1.0, seed: 42 },
      });
      const bakeMs = Date.now() - bakeStart;
      assert.ok(
        poisonEntry && poisonEntry.count > 0 && poisonEntry.fw <= 256,
        `poison-cloud bakes compact valid frames (count=${poisonEntry?.count}, fw=${poisonEntry?.fw})`
      );
      assert.ok(bakeMs < 1500, `poison-cloud bake stays fast (<1500ms, got ${bakeMs}ms)`);
      poisonAtlas.clear();

      // Guard 2: LoginSceneRenderer 4-beat step-through, isPreGameIntroActive lifecycle, external HD backdrop & cache release
      const introCanvas = makeMockCanvas() as HTMLCanvasElement;
      const introCtx = introCanvas.getContext("2d") as unknown as Record<string, unknown>;
      introCtx.setTransform ??= () => {};
      introCtx.beginPath ??= () => {};
      introCtx.moveTo ??= () => {};
      introCtx.lineTo ??= () => {};
      introCtx.closePath ??= () => {};
      introCtx.fill ??= () => {};
      introCtx.createPattern ??= () => null;
      (introCanvas as unknown as { getContext: () => unknown }).getContext = () => introCtx;
      const introScene = new LoginSceneRenderer(introCanvas);
      const seenBeats: number[] = [];
      introScene.onIntroBeatChange = (b) => seenBeats.push(b);
      introScene.hasExternalHdBackdrop = () => true;

      setPreGameIntroActive(false);
      assert.equal(isPreGameIntroActive(), false, "Pre-game intro flag starts inactive");
      introScene.playIntro();
      assert.equal(isPreGameIntroActive(), true, "playIntro() activates pre-game intro guard");
      assert.equal(introScene.getIntroBeat(), 1, "playIntro() starts in Beat 1");

      // Step smoothly through Beat 1 -> Beat 2 -> Beat 3 -> Beat 4 -> Beat 0
      const stepDt = 0.25;
      const totalSteps = Math.ceil((INTRO_TOTAL_DURATION + 0.5) / stepDt);
      for (let i = 0; i < totalSteps; i++) {
        introScene.render(stepDt);
      }
      assert.deepEqual(seenBeats, [1, 2, 3, 4, 0], "Intro traverses exact beat sequence [1, 2, 3, 4, 0]");
      assert.equal(isPreGameIntroActive(), false, "Completing Beat 4 -> Beat 0 clears pre-game intro guard");

      // Verify Beat 4 fallback path (hasExternalHdBackdrop = false) + skipIntro() + dispose() guard cleanup
      introScene.hasExternalHdBackdrop = () => false;
      introScene.playIntro();
      assert.equal(isPreGameIntroActive(), true);
      introScene.render(6.8); // Jump into Beat 4 fallback panorama
      assert.equal(introScene.getIntroBeat(), 4);
      introScene.skipIntro(true);
      assert.equal(isPreGameIntroActive(), false, "skipIntro() clears pre-game intro guard immediately");
      introScene.render(0.016);

      introScene.playIntro();
      assert.equal(isPreGameIntroActive(), true);
      releaseLoginSceneOffscreenCaches();
      introScene.render(0.016); // Lazily rebuilds offscreen bakes including Beat 2 strips & Bayer cache
      assert.equal(introCanvas.width, 960);
      assert.equal(introCanvas.height, 540);
      introScene.dispose();
      assert.equal(isPreGameIntroActive(), false, "dispose() always clears pre-game intro guard");

      // Guard 3: Static source invariants for zero-stall boot & smooth intro
      const loginSceneSrc = fs.readFileSync(path.resolve("src/graphics/loginScene.ts"), "utf8");
      assert.equal(
        (loginSceneSrc.match(/\bMath\.hypot\(/g) ?? []).length,
        0,
        "src/graphics/loginScene.ts must have 0 Math.hypot( calls"
      );
      assert.ok(
        loginSceneSrc.includes("drawCodixelAtlasFrame"),
        "Beat 3 uses canonical Ultra-HD boss_the_eraser atlas frame"
      );
      assert.ok(
        loginSceneSrc.includes("bayerEllipseCache"),
        "LoginSceneRenderer caches 1px Bayer ellipse sprites for 60 FPS blitting"
      );

      const enemyAtlasSrc = fs.readFileSync(path.resolve("src/graphics/enemyAtlas.ts"), "utf8");
      assert.ok(
        enemyAtlasSrc.includes('"source-in"') && enemyAtlasSrc.includes("isPreGameIntroActive"),
        "enemyAtlas.ts uses source-in white silhouette and defers offscreen bake while intro plays"
      );
      assert.ok(
        !enemyAtlasSrc.includes("ctx.getImageData"),
        "enemyAtlas.ts avoids slow full-atlas getImageData pixel loops"
      );

      for (const guardedPath of [
        "src/vfx/vfxManager.ts",
        "src/graphics/codixelAtlas.ts",
        "src/graphics/ropeFrame.ts",
        "src/graphics/pixelSprites.ts",
      ]) {
        const src = fs.readFileSync(path.resolve(guardedPath), "utf8");
        assert.ok(
          src.includes("isPreGameIntroActive"),
          `${guardedPath} defers background baking while pre-game intro is active`
        );
      }
    }
  }

  return "PASS · Suite 64: Ultra-HD Graphics Overhaul, 13-NPC PA1, 7 Armor/8 Ranger/Cursed Weapons, 600-Frame Soak, Quality Governor, VRAM Eviction & Smooth Zero-Stall Intro Invariants";
}
