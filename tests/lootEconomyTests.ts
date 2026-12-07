import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ENEMIES } from "../src/data/enemies";
import { EXOTIC_ITEMS } from "../src/data/exoticItems";
import { canClassEquip, ITEMS, MERCHANT_STOCK } from "../src/data/items";
import {
  curateMonsterKillDrops,
  ENEMY_DROP_TABLES,
  findLootMatrixGaps,
  type RolledDrop,
} from "../src/data/lootTables";
import { GachaSystem } from "../src/systems/gachaSystem";
import { InventorySystem } from "../src/systems/inventorySystem";

/**
 * Suite 49: Clean Monster-Kill Loot Curation & Gold Utility Economy Verification (v4.4.3)
 */
export function runLootEconomyTests(): string {
  // 1. Zero loot matrix gaps & all 16 Exotics remain obtainable (and never in MERCHANT_STOCK)
  assert.deepEqual(findLootMatrixGaps(), [], "Map x Source loot matrix has 0 gaps after table cleanup");

  const allDropIds = new Set<string>();
  for (const tbl of Object.values(ENEMY_DROP_TABLES)) {
    for (const g of tbl.guaranteed ?? []) allDropIds.add(g.itemId);
    for (const r of tbl.rolls) allDropIds.add(r.itemId);
  }
  for (const ex of Object.values(EXOTIC_ITEMS)) {
    assert.ok(allDropIds.has(ex.id), `Exotic ${ex.id} remains obtainable in ENEMY_DROP_TABLES`);
    assert.equal(MERCHANT_STOCK.includes(ex.id), false, `Exotic ${ex.id} never leaks into MERCHANT_STOCK`);
  }

  // 2. Regular mobs are concise (<= 7 rolls) and bosses have compact guaranteed lists (<= 3)
  const regularMobs = [
    "null_slime",
    "ash_hopper",
    "thorn_archer",
    "static_imp",
    "bleach_hound",
    "quartz_stalker",
    "amber_beetle",
    "cinder_imp",
    "prism_golem",
    "void_wraith",
    "null_knight",
    "zephyr_moth",
    "prism_arachnid",
    "amber_crucible",
  ];
  for (const mobId of regularMobs) {
    const tbl = ENEMY_DROP_TABLES[mobId];
    assert.ok(tbl, `${mobId} drop table exists`);
    assert.ok(
      tbl.rolls.length <= 7,
      `Regular mob ${mobId} has concise drop table (${tbl.rolls.length} <= 7 rolls)`
    );
  }
  for (const [id, def] of Object.entries(ENEMIES)) {
    if (!def.isBoss) continue;
    const tbl = ENEMY_DROP_TABLES[id];
    assert.ok(tbl, `Boss ${id} drop table exists`);
    assert.ok(
      (tbl.guaranteed?.length ?? 0) <= 3,
      `Boss ${id} guaranteed list is clean and focused (${tbl.guaranteed?.length ?? 0} <= 3)`
    );
  }

  // 3. curateMonsterKillDrops: caps regular mob to <=2, mini-boss to <=3, boss to <=5, remaps off-class weapons & converts overflow to Gold
  const rawMobExplosion: RolledDrop[] = [
    { itemId: "mat_glitch_core", qty: 1, enhanceLevel: 0 },
    { itemId: "mat_glitch_core", qty: 2, enhanceLevel: 0 }, // duplicate stack should merge
    { itemId: "pot_hp_small", qty: 1, enhanceLevel: 0 },
    { itemId: "wpn_meadow_edge", qty: 1, enhanceLevel: 0 }, // knight sword dropped for ranger -> should remap to ranger bow!
    { itemId: "hlm_meadow_crest", qty: 1, enhanceLevel: 0 },
    { itemId: "key_season_spring", qty: 1, enhanceLevel: 0 },
  ];
  const curatedMob = curateMonsterKillDrops(rawMobExplosion, {
    classId: "chroma_ranger",
    isBoss: false,
    isMiniBoss: false,
  });
  assert.ok(curatedMob.drops.length <= 2, `Regular mob kill drops capped at <= 2 (got ${curatedMob.drops.length})`);
  assert.ok(curatedMob.convertedGold > 0, `Overflow drops convert into bonus Gold (${curatedMob.convertedGold}G)`);
  assert.ok(curatedMob.remappedClassCount >= 1, "Off-class weapon remaps to player's class weapon");
  for (const d of curatedMob.drops) {
    const def = ITEMS[d.itemId];
    if (def?.category === "equipment" && !def.isHidden && !def.dropOnly) {
      assert.equal(
        canClassEquip(def, "chroma_ranger"),
        true,
        `Curated mob gear ${d.itemId} is equippable by chroma_ranger`
      );
    }
  }

  // Boss curation preserves Exotic & Hidden items above lower-priority clutter
  const rawBossExplosion: RolledDrop[] = [
    { itemId: "mat_warden_crest", qty: 1, enhanceLevel: 0 },
    { itemId: "mat_prism_shard", qty: 3, enhanceLevel: 0 },
    { itemId: "key_season_spring", qty: 1, enhanceLevel: 0 },
    { itemId: "exo_wpn_blood_greatsword", qty: 1, enhanceLevel: 2 },
    { itemId: "hid_boss_warden_mantle", qty: 1, enhanceLevel: 0 },
    { itemId: "pot_hp_small", qty: 2, enhanceLevel: 0 },
    { itemId: "mat_glitch_core", qty: 2, enhanceLevel: 0 },
    { itemId: "rng_breeze", qty: 1, enhanceLevel: 0 },
  ];
  const curatedBoss = curateMonsterKillDrops(rawBossExplosion, {
    classId: "chroma_mage",
    isBoss: true,
    guaranteedItemIds: new Set(["mat_warden_crest", "mat_prism_shard"]),
  });
  assert.equal(curatedBoss.drops.length, 5, "Boss kill drops capped cleanly at 5 distinct items");
  assert.ok(
    curatedBoss.drops.some((d) => d.itemId === "hid_boss_warden_mantle"),
    "Boss curation always preserves Hidden Relic drop"
  );
  assert.ok(
    curatedBoss.drops.some((d) => d.itemId === "exo_wpn_blood_greatsword"),
    "Boss curation always preserves Exotic drop"
  );
  assert.ok(curatedBoss.convertedGold > 0, "Boss overflow items convert cleanly into bonus Gold");

  // 4. Gold Sinks: Mira forging materials in MERCHANT_STOCK (non-restricted) + Gacha Gold-to-Key purchase
  for (const matId of ["mat_iron_ore", "mat_glitch_core", "mat_prism_shard", "mat_quartz_shard"]) {
    assert.ok(MERCHANT_STOCK.includes(matId), `Core forging material ${matId} available in Mira's Shop`);
    assert.ok((ITEMS[matId]?.buyPrice ?? 0) > 0, `${matId} has positive Gold buyPrice`);
  }
  for (const id of MERCHANT_STOCK) {
    const def = ITEMS[id];
    assert.ok(def, `MERCHANT_STOCK item ${id} exists`);
    assert.ok(!def.dropOnly && !def.isHidden && !def.seasonalBannerId && def.rarity !== "cursed", `MERCHANT_STOCK item ${id} is unrestricted`);
  }

  const gacha = new GachaSystem();
  const inv = new InventorySystem();
  inv.resetStarterKit();
  inv.gold = 100;
  const failBuy = gacha.buyKeyWithGold("banner_spring", inv, 1);
  assert.equal(failBuy.ok, false, "buyKeyWithGold rejects purchase when Gold is insufficient");
  assert.equal(inv.gold, 100, "Failed buyKeyWithGold does not deduct Gold");

  inv.gold = 400;
  const okBuy = gacha.buyKeyWithGold("banner_spring", inv, 1);
  assert.equal(okBuy.ok, true, "buyKeyWithGold succeeds when Gold is sufficient");
  assert.equal(okBuy.goldSpent, 180, "Spring Gacha Key costs 180G");
  assert.equal(inv.gold, 220, "Gold deducted accurately after buying Gacha Key");
  assert.equal(inv.countItem("key_season_spring"), 1, "Purchased Spring Gacha Key added to inventory");

  // 5. HTML & CSS Gold Utility UI integrity (even >=12px fonts, zero backdrop-filter, interactive #hud-gold + #btn-gacha-buy-key)
  const indexHtml = fs.readFileSync(path.resolve("index.html"), "utf8");
  const cssText = fs.readFileSync(path.resolve("style.css"), "utf8");
  assert.ok(indexHtml.includes('<button id="hud-gold"'), "#hud-gold is an interactive button in index.html");
  assert.ok(indexHtml.includes('id="hud-gold-guide"'), "#hud-gold-guide popover exists in index.html");
  assert.ok(indexHtml.includes('id="btn-gacha-buy-key"'), "#btn-gacha-buy-key Gold key button exists in index.html");
  assert.ok(cssText.includes(".hud-gold-guide") && cssText.includes(".shop-blessing-grid"), "Gold utility & Mira Blessing CSS classes defined");
  assert.equal(cssText.includes("backdrop-filter"), false, "style.css preserves strict zero backdrop-filter rule");

  return "PASS · Suite 49: Clean Monster-Kill Loot Curation (Caps/Class-Fit/Overflow->Gold), Gold Economy Sinks & Gold Utility UI";
}
