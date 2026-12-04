import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildWikiCatalogFromMapDrops,
  validateMapDropsPayload,
  validateWikiCatalog,
  type MapDropsJson,
  type WikiCatalog,
} from "../scripts/buildWikiData";
import { CLASSES } from "../src/data/classes";
import { ALL_ELEMENTS, INFUSABLE_ELEMENTS, REACTION_SPECS } from "../src/data/elements";
import { ENEMIES } from "../src/data/enemies";
import { STARTER_WEAPON_BY_CLASS } from "../src/data/equipments";
import { ITEMS, canClassEquip } from "../src/data/items";
import { BOSS_CODEX, LORE_TABLETS } from "../src/data/lore";
import { MAP_CATALOG } from "../src/data/maps";
import { TRIAL_SHRINES } from "../src/data/progression";
import { QUESTS } from "../src/data/quests";
import { FORGE_RECIPES } from "../src/data/recipes";
import type { LootSourceKind, MapId } from "../src/data/types";
import { WEAPON_SKILLS, getWeaponSkillId } from "../src/data/weaponSkills";
import { WorldSpawner } from "../src/world/spawner";
import {
  createCatalogRendererAdapter,
  escapeHtml,
  formatNumber,
  mountCatalogRoute,
  renderCatalogRouteHtml,
  type WikiCatalogData,
} from "../src/wiki/renderCatalogPages";

function createMockContainer() {
  const listeners = new Map<string, ((event: Event) => void)[]>();
  const element = {
    innerHTML: "",
    addEventListener(type: string, fn: (event: Event) => void) {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    clickTarget(attrs: Record<string, string>) {
      let prevented = false;
      const target = {
        getAttribute: (name: string) => (Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null),
        parentElement: null,
      };
      const event = {
        target,
        preventDefault() {
          prevented = true;
        },
      } as unknown as Event;
      for (const fn of listeners.get("click") ?? []) {
        fn(event);
      }
      return prevented;
    },
  };
  return element as unknown as HTMLElement & {
    innerHTML: string;
    clickTarget: (attrs: Record<string, string>) => boolean;
  };
}

export function runPhase6AutogenTests(results: string[] = []): string[] {
  const root = process.cwd();
  const mapDropsPath = path.join(root, "public", "data", "map-drops.json");
  const catalogPath = path.join(root, "public", "data", "wiki-catalog.json");

  assert.equal(fs.existsSync(mapDropsPath), true, "public/data/map-drops.json must exist");
  assert.equal(fs.existsSync(catalogPath), true, "public/data/wiki-catalog.json must exist");

  const mapDrops = JSON.parse(fs.readFileSync(mapDropsPath, "utf8")) as MapDropsJson;
  const diskRaw = fs.readFileSync(catalogPath, "utf8");
  const diskCatalog = JSON.parse(diskRaw) as WikiCatalog;
  const liveCatalog = buildWikiCatalogFromMapDrops(mapDrops);

  // 1. Exact deterministic parity with live game sources & map-drops.json
  assert.equal(
    diskRaw.replace(/\r\n/g, "\n"),
    `${JSON.stringify(liveCatalog, null, 2)}\n`,
    "public/data/wiki-catalog.json matches deterministic buildWikiCatalogFromMapDrops output with zero drift"
  );
  validateWikiCatalog(diskCatalog);

  // Items parity
  assert.equal(diskCatalog.items.length, Object.keys(ITEMS).length, "All live ITEMS present in wiki-catalog.json");
  const catalogItemMap = new Map(diskCatalog.items.map((i) => [i.id, i]));
  for (const [id, liveItem] of Object.entries(ITEMS)) {
    const entry = catalogItemMap.get(id);
    assert.ok(entry, `Missing item '${id}' in wiki-catalog.json`);
    assert.equal(entry.name, liveItem.name);
    assert.equal(entry.rarity, liveItem.rarity);
    assert.equal(entry.category, liveItem.category);
    assert.equal(entry.sellPrice, liveItem.sellPrice);
    assert.equal(entry.weaponSkillId, liveItem.slot === "weapon" ? getWeaponSkillId(id) : null);
    assert.ok(entry.obtainSources.length >= 1, `Item '${id}' has at least 1 obtainSources link`);
    if (liveItem.category === "equipment") {
      const expectedClasses = CLASSES.filter((c) => canClassEquip(liveItem, c.id)).map((c) => c.id);
      assert.deepEqual(entry.compatibleClasses, expectedClasses, `Compatible classes match for '${id}'`);
    }
  }
  results.push(`PASS wiki-catalog items parity (${diskCatalog.items.length}/${Object.keys(ITEMS).length} items)`);

  // Enemies & live WorldSpawner map-scaled stats parity
  assert.equal(diskCatalog.enemies.length, Object.keys(ENEMIES).length, "All live ENEMIES present");
  const catalogEnemyMap = new Map(diskCatalog.enemies.map((e) => [e.id, e]));
  const spawner = new WorldSpawner();
  const mapsToSample: MapId[] = ["meadow", "quartz", "amber", "ruins", "beach", "marsh", "ice_cave", "volcano", "dungeon_sanctum"];
  const baseOverworldMaps = new Set<MapId>(["meadow", "quartz", "amber", "ruins"]);
  for (const mapId of mapsToSample) {
    spawner.reset([], [], mapId);
    const seenIds = new Set<string>();
    const mapEnemies = baseOverworldMaps.has(mapId)
      ? spawner.enemies.filter((e) => e.biome === mapId)
      : spawner.enemies;
    for (const spawned of mapEnemies) {
      if (seenIds.has(spawned.defId)) continue;
      seenIds.add(spawned.defId);
      const entry = catalogEnemyMap.get(spawned.defId);
      assert.ok(entry, `Enemy '${spawned.defId}' exists in wiki-catalog.json`);
      const mapSpawn = entry.mapSpawns.find((s) => s.mapId === mapId);
      assert.ok(mapSpawn, `Enemy '${spawned.defId}' has mapSpawn for '${mapId}'`);
      assert.equal(mapSpawn.scaledHp, spawned.maxHp, `Scaled HP matches WorldSpawner for ${spawned.defId}@${mapId}`);
      assert.equal(mapSpawn.scaledAtk, spawned.atk, `Scaled ATK matches WorldSpawner for ${spawned.defId}@${mapId}`);
      assert.equal(mapSpawn.scaledDef, spawned.def, `Scaled DEF matches WorldSpawner for ${spawned.defId}@${mapId}`);
      assert.equal(
        mapSpawn.scaledLevel,
        spawned.level,
        `Scaled level matches WorldSpawner for ${spawned.defId}@${mapId}`
      );
    }
  }
  results.push(`PASS wiki-catalog enemies + WorldSpawner scaling parity (${diskCatalog.enemies.length} enemies across 8 combat maps)`);

  // Maps & 100% map-drops.json rows parity
  assert.equal(diskCatalog.maps.length, Object.keys(MAP_CATALOG).length, "All 10 MAP_CATALOG maps present");
  const kinds: LootSourceKind[] = ["enemy", "boss", "chest", "mine"];
  const catalogDropRows = diskCatalog.maps.flatMap((m) => kinds.flatMap((k) => m.drops[k]));
  assert.equal(
    catalogDropRows.length,
    mapDrops.sources.length,
    "wiki-catalog.json preserves 100% of public/data/map-drops.json rows"
  );
  const sortKey = (r: { mapId: string; sourceKind: string; sourceId: string; itemId: string; enhanceLevel: number; firstClearOnly: boolean }) =>
    `${r.mapId}|${r.sourceKind}|${r.sourceId}|${r.itemId}|${r.enhanceLevel}|${r.firstClearOnly}`;
  const sortedCatalogRows = [...catalogDropRows].sort((a, b) => sortKey(a).localeCompare(sortKey(b), "en"));
  const sortedSourceRows = [...mapDrops.sources].sort((a, b) => sortKey(a).localeCompare(sortKey(b), "en"));
  assert.deepEqual(sortedCatalogRows, sortedSourceRows, "Every map drop row matches map-drops.json 1-to-1");
  results.push(`PASS wiki-catalog maps & map-drops.json parity (${diskCatalog.maps.length} maps, ${catalogDropRows.length} rows)`);

  // Classes, Weapon Skills, Elements/Reactions, Forge, Quests, Lore parity
  assert.equal(diskCatalog.classes.length, CLASSES.length);
  for (const cls of CLASSES) {
    const entry = diskCatalog.classes.find((c) => c.id === cls.id);
    assert.ok(entry);
    assert.equal(entry.starterWeaponId, STARTER_WEAPON_BY_CLASS[cls.id]);
    assert.equal(entry.skills.ult.name, cls.skills.ult.name);
  }
  assert.equal(diskCatalog.weaponSkills.length, Object.keys(WEAPON_SKILLS).length);

  assert.equal(diskCatalog.elements.length, ALL_ELEMENTS.length);
  assert.equal(diskCatalog.reactions.length, REACTION_SPECS.length);
  assert.equal(diskCatalog.prismRefraction.boltCount, 3);
  assert.equal(diskCatalog.prismRefraction.peakPartners.length, INFUSABLE_ELEMENTS.length);
  const pairwiseReactionKeys = new Set(
    diskCatalog.reactions.filter((r) => r.group !== "prism").map((r) => r.key)
  );
  assert.equal(pairwiseReactionKeys.size, 28, "All 28 pairwise reactions of 8 infusable elements exist");

  assert.equal(diskCatalog.forge.recipes.length, FORGE_RECIPES.length);
  assert.equal(diskCatalog.forge.enhancement.levels.length, 10);
  assert.equal(diskCatalog.forge.infusion.elements.length, INFUSABLE_ELEMENTS.length);
  assert.equal(diskCatalog.forge.fateForge.tiers.length, 5);

  assert.equal(diskCatalog.quests.length, QUESTS.length);
  assert.equal(diskCatalog.lore.tablets.length, LORE_TABLETS.length);
  assert.equal(diskCatalog.lore.trialShrines.length, TRIAL_SHRINES.length);
  assert.equal(diskCatalog.lore.bossCodex.length, BOSS_CODEX.length);
  results.push("PASS wiki-catalog classes, 44 weapon skills, 9 elements / 28+1 reactions, forge, 25 quests & lore parity");

  // 2. Validator error rejection tests (broken IDs & bad map-drops)
  const badCatalogItem = structuredClone(diskCatalog);
  badCatalogItem.items[0].obtainSources.push({ kind: "drop", label: "Broken", mapId: "unknown_map_xyz" as MapId });
  assert.throws(() => validateWikiCatalog(badCatalogItem), /unknown mapId 'unknown_map_xyz'/);

  const badCatalogRecipe = structuredClone(diskCatalog);
  badCatalogRecipe.forge.recipes[0].materials.push({
    defId: "missing_mat_xyz",
    itemName: "Missing",
    rarity: "common",
    qty: 1,
  });
  assert.throws(() => validateWikiCatalog(badCatalogRecipe), /unknown itemId 'missing_mat_xyz'/);

  const badMapDrops = structuredClone(mapDrops);
  badMapDrops.validation.gaps = 2;
  assert.throws(() => validateMapDropsPayload(badMapDrops), /non-zero validation gaps/);
  results.push("PASS broken cross-reference and map-drops validation rejection");

  // 3. Spoiler flags verification
  assert.equal(catalogItemMap.get("hid_craft_prism_blade")?.spoiler, true);
  assert.equal(catalogItemMap.get("hid_boss_eraser_edge")?.spoiler, true);
  assert.equal(catalogItemMap.get("wp_starfall_blade")?.spoiler, true);
  assert.equal(catalogItemMap.get("mat_origin_star")?.spoiler, true);
  assert.equal(catalogItemMap.get("wpn_starter")?.spoiler, false);

  assert.equal(catalogEnemyMap.get("boss_the_eraser")?.spoiler, true);
  assert.equal(catalogEnemyMap.get("void_gatekeeper")?.spoiler, true);
  assert.equal(catalogEnemyMap.get("null_slime")?.spoiler, false);
  assert.equal(catalogEnemyMap.get("boss_xing_warden")?.spoiler, false);

  assert.equal(diskCatalog.forge.recipes.find((r) => r.id === "rec_wp_starfall_blade")?.spoiler, true);
  assert.equal(diskCatalog.forge.recipes.find((r) => r.id === "rec_quartz_visor")?.spoiler, false);
  assert.equal(diskCatalog.quests.find((q) => q.id === "q_final_eraser")?.spoiler, true);
  assert.equal(diskCatalog.quests.find((q) => q.id === "q_intro_slime")?.spoiler, false);
  assert.equal(diskCatalog.lore.tablets.find((t) => t.id === "lore_ruins_vaelor")?.spoiler, true);
  assert.equal(diskCatalog.lore.tablets.find((t) => t.id === "lore_town_prism")?.spoiler, false);
  assert.equal(diskCatalog.lore.trialShrines.find((s) => s.id === "trial_eraser_echo")?.spoiler, true);
  assert.equal(diskCatalog.lore.trialShrines.find((s) => s.id === "trial_meadow")?.spoiler, false);
  results.push("PASS spoiler flags across hidden items, Act 5 / The Eraser, hidden recipes, Act 5 quests & late lore");

  // 4. Renderer tests across all 8 sections + 3 detail routes + spoiler toggle + XSS + DOM mount
  const uiCatalog = diskCatalog as unknown as WikiCatalogData;
  const allRoutes = [
    "items",
    "enemies",
    "maps",
    "classes",
    "elements",
    "forge",
    "quests",
    "lore",
    "item/wpn_starter",
    "enemy/boss_xing_warden",
    "map/meadow",
  ];
  for (const route of allRoutes) {
    const html = renderCatalogRouteHtml(uiCatalog, route, { showSpoilers: true });
    assert.ok(html.length > 300, `Route '${route}' renders rich HTML`);
    assert.ok(html.includes("data-wiki-route="), `Route '${route}' includes cross-linked data-wiki-route links`);
    assert.equal(html.includes("undefined"), false, `Route '${route}' must not emit literal 'undefined'`);
    assert.equal(html.includes("NaN"), false, `Route '${route}' must not emit literal 'NaN'`);
  }

  assert.equal(formatNumber(13500), "13.500");

  // Spoiler masking when showSpoilers = false vs true
  const itemsHiddenHtml = renderCatalogRouteHtml(uiCatalog, "items", { showSpoilers: false });
  assert.ok(itemsHiddenHtml.includes("[Hiện Spoiler]"));
  assert.equal(itemsHiddenHtml.includes("Kiếm Thất Sắc Nguyên Thủy"), false, "Hidden item name masked when showSpoilers=false");
  assert.equal(itemsHiddenHtml.includes("Ngôi Sao Khởi Nguyên"), false, "Postgame item name masked when showSpoilers=false");
  const itemsShownHtml = renderCatalogRouteHtml(uiCatalog, "items", { showSpoilers: true });
  assert.ok(itemsShownHtml.includes("Kiếm Thất Sắc Nguyên Thủy"));

  const enemiesHiddenHtml = renderCatalogRouteHtml(uiCatalog, "enemies", { showSpoilers: false });
  assert.ok(enemiesHiddenHtml.includes("[Hiện Spoiler]"));
  assert.equal(enemiesHiddenHtml.includes("THE ERASER — THỰC THỂ XÓA SẮC"), false);
  const enemiesShownHtml = renderCatalogRouteHtml(uiCatalog, "enemies", { showSpoilers: true });
  assert.ok(enemiesShownHtml.includes("THE ERASER — THỰC THỂ XÓA SẮC"));

  const eraserDetailMasked = renderCatalogRouteHtml(uiCatalog, "enemy/boss_the_eraser", { showSpoilers: false });
  assert.ok(eraserDetailMasked.includes("[Hiện Spoiler]"));
  assert.equal(eraserDetailMasked.includes("Thiên Thần Sáu Cánh"), false);

  const forgeHiddenHtml = renderCatalogRouteHtml(uiCatalog, "forge", { showSpoilers: false });
  assert.ok(forgeHiddenHtml.includes("[Hiện Spoiler]"));
  assert.equal(forgeHiddenHtml.includes("Thánh Kiếm Sao Rơi"), false);
  assert.equal(forgeHiddenHtml.includes("Ngôi Sao Khởi Nguyên"), false);

  const questsHiddenHtml = renderCatalogRouteHtml(uiCatalog, "quests", { showSpoilers: false });
  assert.ok(questsHiddenHtml.includes("[Hiện Spoiler]"));
  assert.equal(questsHiddenHtml.includes("Chấm Dứt Đại Phân Rã Trắng"), false);

  const loreHiddenHtml = renderCatalogRouteHtml(uiCatalog, "lore", { showSpoilers: false });
  assert.ok(loreHiddenHtml.includes("[Hiện Spoiler]"));
  assert.equal(loreHiddenHtml.includes("Nhật Ký Cuối Cùng Của Kiến Trúc Sư Vaelor"), false);
  assert.equal(loreHiddenHtml.includes("Tàn Ảnh Thực Thể Xóa Sắc"), false);

  // XSS escaping test
  assert.equal(escapeHtml(`<script>alert("x")</script>`), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  const xssCatalog = structuredClone(uiCatalog);
  xssCatalog.items[0].name = `<img src=x onerror="alert(1)">`;
  xssCatalog.items[0].desc = `<script>evil()</script>`;
  const xssHtml = renderCatalogRouteHtml(xssCatalog, "items", { showSpoilers: true });
  assert.equal(xssHtml.includes("<script>"), false, "Script tag must be escaped");
  assert.equal(xssHtml.includes(`<img src=x`), false, "Injected img tag must be escaped");
  assert.ok(xssHtml.includes("&lt;script&gt;evil()&lt;/script&gt;"));

  // Interactive DOM mount test (per-card spoiler reveal + navigation)
  const container = createMockContainer();
  let navigatedTo = "";
  mountCatalogRoute(container, uiCatalog, "enemies", {
    showSpoilers: false,
    onNavigate: (r) => {
      navigatedTo = r;
    },
  });
  assert.equal(container.innerHTML.includes("THE ERASER — THỰC THỂ XÓA SẮC"), false);
  assert.ok(container.innerHTML.includes('data-reveal-spoiler="enemy:boss_the_eraser"'));
  container.clickTarget({ "data-wiki-reveal": "enemy:boss_the_eraser" });
  assert.ok(
    container.innerHTML.includes("THE ERASER — THỰC THỂ XÓA SẮC"),
    "Clicking [Hiện Spoiler] reveals that specific enemy card in place"
  );
  container.clickTarget({ "data-wiki-route": "enemy/boss_xing_warden" });
  assert.equal(navigatedTo, "enemy/boss_xing_warden");

  // Query filter route + p6-shell adapter tests
  const sampleConsumable = diskCatalog.items.find((it) => it.category === "consumable");
  assert.ok(sampleConsumable);
  const equipmentFilteredHtml = renderCatalogRouteHtml(uiCatalog, "items?filter=equipment", { showSpoilers: true });
  assert.ok(equipmentFilteredHtml.includes('class="px-btn sm active" data-wiki-filter="equipment"'));
  assert.ok(equipmentFilteredHtml.includes('data-wiki-route="#items?filter=equipment"'));
  assert.equal(
    equipmentFilteredHtml.includes(`item/${sampleConsumable.id}`),
    false,
    "Equipment filter excludes consumables"
  );

  const adapter = createCatalogRendererAdapter();
  const loadingHtml = adapter.renderSection("items", { catalog: null, catalogLoaded: false, showSpoilers: false });
  assert.ok(loadingHtml.includes("Đang tải"));
  const adapterEquipmentHtml = adapter.renderSection("items", {
    catalog: uiCatalog,
    catalogLoaded: true,
    showSpoilers: true,
    route: { section: "items", query: { filter: "equipment" } },
  });
  assert.ok(adapterEquipmentHtml.includes(ITEMS.wpn_starter.name));
  assert.equal(adapterEquipmentHtml.includes(`item/${sampleConsumable.id}`), false);
  const adapterEraserRevealed = adapter.renderSection("enemies", {
    catalog: uiCatalog,
    catalogLoaded: true,
    showSpoilers: false,
    revealedSpoilerIds: new Set(["enemy:boss_the_eraser"]),
  });
  assert.ok(adapterEraserRevealed.includes("THE ERASER — THỰC THỂ XÓA SẮC"));
  assert.ok(
    adapter
      .renderItemDetail("wpn_starter", { catalog: uiCatalog, catalogLoaded: true, showSpoilers: true })
      .includes(ITEMS.wpn_starter.name)
  );
  assert.ok(
    adapter
      .renderEnemyDetail("boss_xing_warden", { catalog: uiCatalog, catalogLoaded: true, showSpoilers: true })
      .includes(ENEMIES.boss_xing_warden.name)
  );
  assert.ok(
    adapter
      .renderMapDetail("meadow", { catalog: uiCatalog, catalogLoaded: true, showSpoilers: true })
      .includes(MAP_CATALOG.meadow.name)
  );
  results.push("PASS renderCatalogPages.ts (8 sections + 3 detail views, spoiler masking, XSS escaping, DOM mount & p6-shell adapter)");

  return results;
}

const entryArg = typeof process !== "undefined" && Array.isArray(process.argv) ? process.argv[1] ?? "" : "";
const isDirectExecution = /phase6AutogenTests\.(ts|mts|js|mjs)$/.test(entryArg.replace(/\\/g, "/"));
if (isDirectExecution) {
  try {
    const results = runPhase6AutogenTests();
    for (const line of results) console.log(line);
    console.log(`ALL ${results.length} Phase 6 Autogen Wiki checks passed!`);
  } catch (err) {
    console.error(err instanceof Error ? err.stack ?? err.message : err);
    process.exit(1);
  }
}
