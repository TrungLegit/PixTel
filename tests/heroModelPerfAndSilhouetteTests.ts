import assert from "node:assert/strict";
import { CLASSES } from "../src/data/classes";
import type { ClassId, HeroVisualLoadout } from "../src/data/types";
import { buildDynamicHeroFrames } from "../src/graphics/heroSprites";
import { sprites } from "../src/graphics/pixelSprites";
import {
  drawPixelfxHero,
  getClassShowcaseEquipment,
  getClassSilhouetteProfile,
  getOrBakePixelfxHero,
  getPixelfxHeroCacheStats,
} from "../src/graphics/pixelfxHeroModels";

export function runHeroModelPerfAndSilhouetteTests(
  makeMockCanvas: (w?: number, h?: number) => HTMLCanvasElement
): string {
  // 1. Silhouette Test: All 5 classes have 100% unique headgear & backAccessory (zero shared cape/hood!)
  const classIds: ClassId[] = CLASSES.map((c) => c.id);
  assert.equal(classIds.length, 5, "Expected 5 playable classes");
  const headgears = new Set<string>();
  const backAccs = new Set<string>();
  for (const cid of classIds) {
    const prof = getClassSilhouetteProfile(cid);
    assert.ok(prof.headgear, `${cid} has defined headgear`);
    assert.ok(prof.backAccessory && prof.backAccessory !== "none", `${cid} has defined backAccessory`);
    headgears.add(prof.headgear!);
    backAccs.add(prof.backAccessory!);
  }
  assert.equal(headgears.size, 5, "All 5 classes have distinct headgear silhouettes");
  assert.equal(backAccs.size, 5, "All 5 classes have distinct backAccessory silhouettes");
  assert.equal(getClassSilhouetteProfile("chroma_mage").backAccessory, "chroma_halo");
  assert.equal(getClassSilhouetteProfile("chroma_ranger").headgear, "ranger_circlet");
  assert.equal(getClassSilhouetteProfile("chroma_ranger").backAccessory, "quiver_cloak");

  // 2. Lazy-Bake Verification: Normal bake creates ONLY colorCanvas + lightCanvas (white/bleached stay unallocated!)
  const freshKnight = getOrBakePixelfxHero(
    "prism_knight",
    { weapon: { uid: "lazy_t_w", defId: "wpn_starter", qty: 1, enhanceLevel: 0 } },
    "idle",
    3,
    1,
    "right",
    0.77
  );
  assert.equal(freshKnight.hasWhiteCanvas(), false, "whiteCanvas is NOT allocated eagerly on normal bake");
  assert.equal(freshKnight.hasBleachedCanvas(), false, "bleachedCanvas is NOT allocated eagerly on normal bake");
  const wc = freshKnight.whiteCanvas;
  assert.ok(wc.width === freshKnight.w, "whiteCanvas materializes lazily on hitFlash demand");
  assert.equal(freshKnight.hasWhiteCanvas(), true);
  assert.equal(freshKnight.hasBleachedCanvas(), false, "bleachedCanvas stays lazy even after whiteCanvas is used");
  const bc = freshKnight.bleachedCanvas;
  assert.ok(bc.width === freshKnight.w, "bleachedCanvas materializes lazily on bleached demand");
  assert.equal(freshKnight.hasBleachedCanvas(), true);

  // 3. Cached Dash Echo Tints (ZERO per-frame silCv source-in re-tinting!)
  const dashCanvas = makeMockCanvas(240, 160);
  const dashCtx = dashCanvas.getContext("2d")!;
  const rogueEquip = getClassShowcaseEquipment("bit_rogue");
  const rogueDashBaked = getOrBakePixelfxHero("bit_rogue", rogueEquip, "dash", 1, 1, "right", 0.62);
  const tintBefore = rogueDashBaked.getTintedCount();
  for (let i = 0; i < 8; i++) {
    drawPixelfxHero(dashCtx, {
      classId: "bit_rogue",
      equipment: rogueEquip,
      x: 120,
      y: 110,
      walkFrame: 1,
      facing: 1,
      animState: "dash",
      dashAngle: 0,
      time: i * 0.016,
    });
  }
  assert.ok(
    rogueDashBaked.getTintedCount() >= 2 && rogueDashBaked.getTintedCount() <= tintBefore + 2,
    `Dash echoes cache exactly 2 tint canvases per frame (got ${rogueDashBaked.getTintedCount()})`
  );
  const echoRefA = rogueDashBaked.getTintedCanvas("#ff3b7f");
  const echoRefB = rogueDashBaked.getTintedCanvas("#ff3b7f");
  assert.strictEqual(echoRefA, echoRefB, "Cached dash echo tint returns identical offscreen canvas reference");

  // 4. Merged Single "lighter" Pass + Pre-baked 7x7 Accessory Sprite Draw
  let lighterSwitchCount = 0;
  let drawImageCount = 0;
  let curComp = "source-over";
  const spyCanvas = makeMockCanvas(200, 160);
  const spyCtx = spyCanvas.getContext("2d")!;
  const origDrawImage = spyCtx.drawImage.bind(spyCtx);
  spyCtx.drawImage = ((...args: unknown[]) => {
    drawImageCount++;
    return (origDrawImage as (...a: unknown[]) => void)(...args);
  }) as typeof spyCtx.drawImage;
  Object.defineProperty(spyCtx, "globalCompositeOperation", {
    get() {
      return curComp;
    },
    set(v: string) {
      if (v === "lighter" && curComp !== "lighter") lighterSwitchCount++;
      curComp = v;
    },
    configurable: true,
  });
  drawPixelfxHero(spyCtx, {
    classId: "chroma_ranger",
    equipment: getClassShowcaseEquipment("chroma_ranger"),
    x: 100,
    y: 110,
    walkFrame: 0,
    facing: 1,
    animState: "run",
    time: 1.2,
    setAuraColor: "#4ade80",
    rangerPrecisionStacks: 5,
    rangerWindEmpowered: true,
  });
  assert.equal(
    lighterSwitchCount,
    1,
    `Merged lighter pass switches globalCompositeOperation='lighter' at most once per hero (got ${lighterSwitchCount})`
  );
  assert.ok(drawImageCount >= 5, "Draws body, merged aura/light, and pre-baked 7x7 accessory sprite via drawImage");
  assert.ok(
    getPixelfxHeroCacheStats().accessorySpriteCount >= 1,
    "Pre-baked 7x7 accessory sprite cache populated cleanly"
  );

  // 5. True LRU Cache Cap Verification (<= 420 on FRAME_CACHE & <= 320 on dynamicHeroCache)
  for (let i = 0; i < 450; i++) {
    const cid = classIds[i % 5];
    const scale = 0.5 + (i % 90) * 0.01;
    getOrBakePixelfxHero(cid, {}, "idle", i % 4, i % 2 === 0 ? 1 : -1, "right", scale);
  }
  const cacheStats = getPixelfxHeroCacheStats();
  assert.ok(
    cacheStats.size <= cacheStats.maxSize && cacheStats.maxSize <= 500 && cacheStats.maxSize >= 300,
    `FRAME_CACHE strictly capped by LRU (${cacheStats.size}/${cacheStats.maxSize})`
  );
  const dynStats = sprites.getDynamicHeroCacheStats();
  assert.ok(dynStats.maxSize >= 200 && dynStats.maxSize <= 500, `dynamicHeroCache LRU cap configured (${dynStats.maxSize})`);

  // 6. Dedicated 2D buildChromaRangerFrame & Distinct Level-1 drawUnarmoredNovice Silhouettes
  const gearedLoadout: HeroVisualLoadout = {
    weaponTier: "rare",
    armorTier: "rare",
    ringTier: "rare",
    chipTier: "rare",
    weaponEnhance: 5,
  };
  const ranger2d = buildDynamicHeroFrames("chroma_ranger", gearedLoadout)[0];
  const rogue2d = buildDynamicHeroFrames("bit_rogue", gearedLoadout)[0];
  let rangerVsRogueDiff = 0;
  for (let i = 0; i < ranger2d.actor.pixels.length; i++) {
    if (ranger2d.actor.pixels[i] !== rogue2d.actor.pixels[i]) rangerVsRogueDiff++;
  }
  assert.ok(
    rangerVsRogueDiff > 40,
    `Dedicated buildChromaRangerFrame diverges sharply from buildBitRogueFrame (${rangerVsRogueDiff}px diff)`
  );

  // Level-1 Unarmored Novices retain unmistakable class head/back accents across all 5 classes!
  const noviceLoadout: HeroVisualLoadout = {
    weaponTier: "none",
    armorTier: "none",
    ringTier: "none",
    chipTier: "none",
    weaponEnhance: 0,
  };
  const noviceSprites = classIds.map((cid) => ({
    cid,
    pixels: buildDynamicHeroFrames(cid, noviceLoadout)[0].actor.pixels,
  }));
  for (let i = 0; i < noviceSprites.length; i++) {
    for (let j = i + 1; j < noviceSprites.length; j++) {
      let diff = 0;
      const a = noviceSprites[i].pixels;
      const b = noviceSprites[j].pixels;
      for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) diff++;
      assert.ok(
        diff > 15,
        `Lv.1 novice ${noviceSprites[i].cid} vs ${noviceSprites[j].cid} visually distinct (${diff}px diff)`
      );
    }
  }

  // 7. 3D Pixelfx Silhouette Pairwise Distinctness + Mage Hover Run + All 5 Live Signature Details
  const runBakes = classIds.map((cid) => ({
    cid,
    baked: getOrBakePixelfxHero(cid, getClassShowcaseEquipment(cid), "run", 1, 1, "right", 0.62),
  }));
  for (let i = 0; i < runBakes.length; i++) {
    for (let j = i + 1; j < runBakes.length; j++) {
      let diff = 0;
      const a = runBakes[i].baked.actor.pixels;
      const b = runBakes[j].baked.actor.pixels;
      for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) diff++;
      assert.ok(
        diff > 40,
        `3D pixelfx ${runBakes[i].cid} vs ${runBakes[j].cid} pass Silhouette Test (${diff}px diff)`
      );
    }
  }

  // Verify Chroma Mage hovers higher off the ground during Run than grounded Prism Knight!
  const lowestOpaqueY = (pixels: Uint32Array, w: number, h: number): number => {
    let maxY = 0;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        if ((pixels[py * w + px] >>> 24) > 128) maxY = py;
      }
    }
    return maxY;
  };
  const knightRun = runBakes.find((r) => r.cid === "prism_knight")!.baked;
  const mageRun = runBakes.find((r) => r.cid === "chroma_mage")!.baked;
  const knightBottomY = lowestOpaqueY(knightRun.actor.pixels, knightRun.w, knightRun.h);
  const mageBottomY = lowestOpaqueY(mageRun.actor.pixels, mageRun.w, mageRun.h);
  assert.ok(
    mageBottomY < knightBottomY,
    `Chroma Mage levitates above ground while running (mageBottomY=${mageBottomY} < knightBottomY=${knightBottomY})`
  );

  // Smoke-render all 5 Class Signature live visual effects cleanly
  const sigCanvas = makeMockCanvas(240, 160);
  const sigCtx = sigCanvas.getContext("2d")!;
  drawPixelfxHero(sigCtx, {
    classId: "prism_knight",
    equipment: getClassShowcaseEquipment("prism_knight"),
    x: 40,
    y: 100,
    walkFrame: 0,
    facing: 1,
    animState: "idle",
    time: 0.2, // triggers rainbow shield glint
    prismStacks: 5,
  });
  drawPixelfxHero(sigCtx, {
    classId: "chroma_mage",
    equipment: getClassShowcaseEquipment("chroma_mage"),
    x: 80,
    y: 100,
    walkFrame: 1,
    facing: 1,
    animState: "run",
    time: 1.4,
    mageNextElement: "volt",
  });
  drawPixelfxHero(sigCtx, {
    classId: "bit_rogue",
    equipment: getClassShowcaseEquipment("bit_rogue"),
    x: 120,
    y: 100,
    walkFrame: 0,
    facing: 1,
    animState: "idle",
    time: 2.35, // triggers micro-glitch RGB split
    rogueCritEmpowered: true,
    roguePostDashGlitch: true,
  });
  drawPixelfxHero(sigCtx, {
    classId: "pixel_tinker",
    equipment: getClassShowcaseEquipment("pixel_tinker"),
    x: 160,
    y: 100,
    walkFrame: 2,
    facing: 1,
    animState: "idle",
    time: 0.8,
    tinkerTurretTether: { dx: 36, dy: -12, overclocked: true },
  });
  drawPixelfxHero(sigCtx, {
    classId: "chroma_ranger",
    equipment: getClassShowcaseEquipment("chroma_ranger"),
    x: 200,
    y: 100,
    walkFrame: 1,
    facing: 1,
    animState: "run",
    time: 1.1,
    rangerPrecisionStacks: 6,
    rangerWindEmpowered: true,
  });

  return "PASS · Suite 54: v4.4.8 Hero Model Perf (Cached Dash Tints, Lazy-Bake LRU, 7x7 Accessory Bake, Merged Lighter Pass) & 5-Class Distinct Silhouettes/Soul Details";
}
