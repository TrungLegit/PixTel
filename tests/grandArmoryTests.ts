import assert from "node:assert/strict";
import codixelIconsMeta from "../src/assets/codixel-icons.json";
import { ALL_ELEMENTS } from "../src/data/elements";
import {
  GRAND_ARMORY_DROPS_BY_ENEMY,
  GRAND_ARMORY_ITEMS,
  GRAND_ARMORY_MERCHANT_IDS,
  GRAND_ARMORY_RECIPES,
  GRAND_ARMORY_SET_BONUSES,
} from "../src/data/grandArmory";
import { ITEMS, MERCHANT_STOCK, canClassEquip, createItemInstance } from "../src/data/items";
import { ENEMY_DROP_TABLES } from "../src/data/lootTables";
import { FORGE_RECIPES } from "../src/data/recipes";
import { ALL_SET_BONUSES } from "../src/data/sets";
import { WEAPON_SKILLS } from "../src/data/weaponSkills";
import type {
  CanonicalElement,
  ClassId,
  EquipSlot,
  ItemTier,
  RangerWeaponSubtype,
  Rarity,
} from "../src/data/types";
import { InventorySystem, recalculatePlayerStats } from "../src/systems/inventorySystem";

const ALL_CLASSES: ClassId[] = [
  "prism_knight",
  "chroma_mage",
  "bit_rogue",
  "pixel_tinker",
  "chroma_ranger",
];

const ALL_RARITIES: Rarity[] = ["common", "uncommon", "rare", "epic", "cursed", "legendary"];

export function runGrandArmoryTests(makeTestPlayer: (classId: ClassId) => unknown): string {
  const iconFrames = codixelIconsMeta.frames as Record<string, { x: number; y: number; w: number; h: number }>;
  const gaItems = Object.values(GRAND_ARMORY_ITEMS);

  // 1. Exact 200 new Grand Armory equipment items merged into ITEMS with zero collisions
  assert.equal(gaItems.length, 200, `GRAND_ARMORY_ITEMS has exactly 200 items (got ${gaItems.length})`);
  assert.ok(Object.keys(ITEMS).length >= 420, `Total ITEMS catalog expanded to >= 420 items (got ${Object.keys(ITEMS).length})`);

  // 2. Exact slot & class distribution (100 weapons = 20x5, 35 helmets, 35 armors, 30 accessories)
  const slotCounts: Record<EquipSlot, number> = { weapon: 0, helmet: 0, armor: 0, accessory: 0 };
  const classCounts: Record<ClassId | "all", number> = {
    prism_knight: 0,
    chroma_mage: 0,
    bit_rogue: 0,
    pixel_tinker: 0,
    chroma_ranger: 0,
    all: 0,
  };
  const classWeaponCounts: Record<ClassId, number> = {
    prism_knight: 0,
    chroma_mage: 0,
    bit_rogue: 0,
    pixel_tinker: 0,
    chroma_ranger: 0,
  };
  const tierCounts: Record<ItemTier, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const raritySet = new Set<Rarity>();
  const elementSet = new Set<CanonicalElement>();
  const levelSet = new Set<number>();
  const rangerSubtypes = new Set<RangerWeaponSubtype>();

  for (const item of gaItems) {
    assert.equal(ITEMS[item.id], item, `Grand Armory item ${item.id} registered cleanly in ITEMS`);
    assert.equal(item.category, "equipment", `${item.id} is equipment`);
    assert.ok(item.slot && item.slot in slotCounts, `${item.id} uses a valid 4-slot equip slot`);
    slotCounts[item.slot!] += 1;

    const reqClass = item.requiredClass ?? "all";
    classCounts[reqClass] += 1;

    assert.ok(item.tier && item.tier >= 1 && item.tier <= 5, `${item.id} has valid tier 1..5`);
    tierCounts[item.tier!] += 1;

    raritySet.add(item.rarity);
    assert.ok(item.innateElement, `${item.id} defines innateElement`);
    elementSet.add(item.innateElement!);

    assert.ok(
      typeof item.requiredLevel === "number" && item.requiredLevel >= 1 && item.requiredLevel <= 28,
      `${item.id} has requiredLevel in [1, 28]`
    );
    levelSet.add(item.requiredLevel!);

    // Valid codixel 24x24 icon frame
    assert.ok(item.spriteKey && iconFrames[item.spriteKey], `${item.id} references valid codixel spriteKey (${item.spriteKey})`);
    assert.equal(iconFrames[item.spriteKey!].w, 24);
    assert.equal(iconFrames[item.spriteKey!].h, 24);

    // Price & stat invariants
    assert.ok(item.sellPrice > 0, `${item.id} sellPrice > 0`);
    if (item.buyPrice !== undefined) {
      assert.ok(item.buyPrice >= item.sellPrice, `${item.id} buyPrice >= sellPrice`);
    }
    if (item.passive?.cooldownSec !== undefined) {
      assert.ok(Number.isFinite(item.passive.cooldownSec) && item.passive.cooldownSec > 0, `${item.id} valid passive cooldownSec`);
    }
    const st = item.baseStats ?? {};
    if (st.skillCdPct !== undefined) {
      assert.ok(st.skillCdPct >= -40 && st.skillCdPct <= 0, `${item.id} skillCdPct in [-40, 0]`);
    }
    if (st.staminaCostPct !== undefined) {
      assert.ok(st.staminaCostPct >= -45 && st.staminaCostPct <= 0, `${item.id} staminaCostPct in [-45, 0]`);
    }
    if (st.def !== undefined && st.def < 0) {
      assert.equal(item.rarity, "cursed", `${item.id} negative def only allowed on cursed rarity`);
    }

    // Weapons: strict class-lock & registered WeaponSkillId
    if (item.slot === "weapon") {
      assert.ok(item.requiredClass && item.requiredClass !== "all", `Weapon ${item.id} is strictly class-locked`);
      classWeaponCounts[item.requiredClass] += 1;
      assert.ok(item.weaponSkillId && WEAPON_SKILLS[item.weaponSkillId], `Weapon ${item.id} resolves registered weaponSkillId`);
      assert.equal(canClassEquip(item, item.requiredClass), true, `${item.requiredClass} can equip ${item.id}`);
      for (const otherCls of ALL_CLASSES) {
        if (otherCls !== item.requiredClass) {
          assert.equal(canClassEquip(item, otherCls), false, `${otherCls} cannot equip ${item.id}`);
        }
      }
      if (item.requiredClass === "chroma_ranger") {
        assert.ok(item.rangerSpec, `Ranger weapon ${item.id} defines rangerSpec`);
        rangerSubtypes.add(item.rangerSpec!.subtype);
      }
    }
  }

  assert.equal(slotCounts.weapon, 100, "100 new weapons");
  assert.equal(slotCounts.helmet, 35, "35 new helmets");
  assert.equal(slotCounts.armor, 35, "35 new armors");
  assert.equal(slotCounts.accessory, 30, "30 new accessories");

  for (const cls of ALL_CLASSES) {
    assert.equal(classWeaponCounts[cls], 20, `${cls} has exactly 20 new weapons`);
    assert.equal(classCounts[cls], 30, `${cls} has exactly 30 dedicated new items (20 wpn + 4 hlm + 4 arm + 2 acc)`);
  }
  assert.equal(classCounts.all, 50, "50 universal new items across helmet/armor/accessory");
  assert.equal(rangerSubtypes.size, 8, "Chroma Ranger new weapons cover all 8 bow & crossbow subtypes");

  for (const t of [1, 2, 3, 4, 5] as ItemTier[]) {
    assert.ok(tierCounts[t] >= 25, `Tier ${t} has >= 25 new items (got ${tierCounts[t]})`);
  }
  for (const rar of ALL_RARITIES) {
    assert.ok(raritySet.has(rar), `Rarity '${rar}' represented in Grand Armory`);
  }
  for (const el of ALL_ELEMENTS) {
    assert.ok(elementSet.has(el), `Element '${el}' represented in Grand Armory`);
  }
  assert.ok(levelSet.size >= 18, `Rich requiredLevel spread across Lv.1..28 (${levelSet.size} distinct levels)`);

  // 3. 10 new 3-piece Set Bonuses registered & activatable via InventorySystem + recalculatePlayerStats
  const gaSetEntries = Object.values(GRAND_ARMORY_SET_BONUSES);
  assert.equal(gaSetEntries.length, 10, "10 new 3-piece Set Bonuses defined");
  for (const s of gaSetEntries) {
    assert.ok(ALL_SET_BONUSES[s.id], `Set ${s.id} merged into ALL_SET_BONUSES`);
    assert.equal(s.maxPieces, 3, `Set ${s.id} is a 3-piece set`);
    assert.equal(s.pieceIds?.length, 3, `Set ${s.id} lists 3 valid pieceIds`);
    for (const pid of s.pieceIds ?? []) {
      assert.ok(GRAND_ARMORY_ITEMS[pid], `Set piece ${pid} exists in GRAND_ARMORY_ITEMS`);
      assert.equal(GRAND_ARMORY_ITEMS[pid].setId, s.id, `Set piece ${pid} links back to ${s.id}`);
    }
  }

  // Runtime activation check: equip full 3-piece set_ga_bulwark on a Lv.25 Prism Knight
  const player = makeTestPlayer("prism_knight") as Parameters<typeof recalculatePlayerStats>[0];
  player.level = 25;
  const inv = new InventorySystem();
  recalculatePlayerStats(player, inv, false);
  const baseDef = player.def;
  const baseMaxHp = player.maxHp;
  for (const pid of GRAND_ARMORY_SET_BONUSES.set_ga_bulwark.pieceIds!) {
    const inst = createItemInstance(pid, 1, 0);
    assert.equal(inv.addExistingInstance(inst), true, `Added ${pid} to bag`);
    const res = inv.equipFromBag(inst.uid, player.classId, player.level);
    assert.equal(res.ok, true, `Prism Knight equips ${pid}: ${res.reason ?? ""}`);
  }
  recalculatePlayerStats(player, inv, false);
  assert.ok(player.def > baseDef + 30, `Equipping 3-piece set_ga_bulwark boosts DEF (${baseDef} -> ${player.def})`);
  assert.ok(player.maxHp > baseMaxHp + 200, `Equipping 3-piece set_ga_bulwark boosts MaxHP (${baseMaxHp} -> ${player.maxHp})`);

  // 4. Merchant Stock, 50 Forge Recipes, and 100% T2-T5 Drop Table Coverage
  assert.ok(GRAND_ARMORY_MERCHANT_IDS.length >= 40, `Curated T1-T3 Merchant Stock added (${GRAND_ARMORY_MERCHANT_IDS.length} items)`);
  for (const mid of GRAND_ARMORY_MERCHANT_IDS) {
    assert.ok(MERCHANT_STOCK.includes(mid), `${mid} present in MERCHANT_STOCK`);
    assert.ok((ITEMS[mid].buyPrice ?? 0) >= ITEMS[mid].sellPrice, `${mid} has valid buyPrice >= sellPrice`);
  }

  assert.equal(GRAND_ARMORY_RECIPES.length, 50, "50 Grand Armory Forge Recipes added");
  for (const rec of GRAND_ARMORY_RECIPES) {
    assert.ok(FORGE_RECIPES.some((r) => r.id === rec.id), `Recipe ${rec.id} merged into FORGE_RECIPES`);
    assert.ok(ITEMS[rec.resultDefId], `Recipe ${rec.id} result ${rec.resultDefId} exists`);
    for (const mat of rec.materials) {
      assert.ok(ITEMS[mat.defId], `Recipe ${rec.id} material ${mat.defId} exists`);
    }
  }

  const droppedIds = new Set<string>();
  for (const tbl of Object.values(ENEMY_DROP_TABLES)) {
    for (const e of [...(tbl.guaranteed ?? []), ...tbl.rolls]) droppedIds.add(e.itemId);
  }
  const dropHostCount = Object.keys(GRAND_ARMORY_DROPS_BY_ENEMY).length;
  assert.equal(dropHostCount, 12, "Grand Armory drops distributed across 12 Mini-Bosses & Bosses");
  for (const item of gaItems) {
    if ((item.tier ?? 1) >= 2) {
      assert.ok(droppedIds.has(item.id), `T${item.tier} item ${item.id} appears in ENEMY_DROP_TABLES`);
    }
  }

  return (
    `PASS · Suite 60: v4.6.0 Grand Armory — 200 New Equipment (20×5 Class Weapons, 35 Helmets, 35 Armors, 30 Accessories), ` +
    `10 New 3-Piece Sets, 50 Forge Recipes & 100% T2-T5 Drop Coverage (Catalog = ${Object.keys(ITEMS).length} items)`
  );
}
