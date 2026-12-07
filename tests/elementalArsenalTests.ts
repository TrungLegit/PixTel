import assert from "node:assert/strict";
import codixelIconsMeta from "../src/assets/codixel-icons.json";
import { ALL_ELEMENTS } from "../src/data/elements";
import { ELEMENTAL_ARSENAL_ITEMS, MULTI_CLASS_ARSENAL_ITEMS, RANGER_ARSENAL_ITEMS } from "../src/data/elementalArsenal";
import { GACHA_BANNERS } from "../src/data/gacha";
import { ITEMS, MERCHANT_STOCK, canClassEquip, createItemInstance } from "../src/data/items";
import { ENEMY_DROP_TABLES } from "../src/data/lootTables";
import { FORGE_RECIPES } from "../src/data/recipes";
import { ALL_SET_BONUSES } from "../src/data/sets";
import type { CanonicalElement, ClassId, EquipSlot, ItemTier, RangerWeaponSubtype } from "../src/data/types";
import { PixTelOpenWorldGame } from "../src/game";
import type { CombatContext } from "../src/systems/combat";

export function runElementalArsenalTests(makeMockCanvas: () => unknown): string {
  const iconFrames = codixelIconsMeta.frames as Record<string, { x: number; y: number; w: number; h: number }>;

  // 1. Catalog counts, 26 bespoke 24x24 Codixel icons, level curve (Lv.4..Lv.24), and 9-element diversity
  const arsenalList = Object.values(ELEMENTAL_ARSENAL_ITEMS);
  assert.equal(Object.keys(RANGER_ARSENAL_ITEMS).length, 10, "10 new Ranger T2-T5 Arsenal items registered");
  assert.equal(Object.keys(MULTI_CLASS_ARSENAL_ITEMS).length, 16, "16 new Multi-Class & Set Arsenal items registered");
  assert.equal(arsenalList.length, 26, "26 total Elemental Arsenal items registered");

  const foundElements = new Set<CanonicalElement>();
  const foundLevels = new Set<number>();
  for (const item of Object.values(ITEMS)) {
    const el = item.innateElement ?? item.rangerSpec?.element;
    if (el) foundElements.add(el);
  }
  for (const item of arsenalList) {
    assert.ok(ITEMS[item.id], `Arsenal item ${item.id} merged into ITEMS`);
    assert.ok(item.spriteKey && iconFrames[item.spriteKey], `Arsenal item ${item.id} has 24x24 codixel icon`);
    assert.equal(iconFrames[item.spriteKey!].w, 24);
    assert.equal(iconFrames[item.spriteKey!].h, 24);
    assert.ok(item.requiredLevel && item.requiredLevel >= 4 && item.requiredLevel <= 24, `${item.id} defines requiredLevel in [4, 24]`);
    assert.ok(item.innateElement, `${item.id} defines innateElement`);
    assert.ok(item.passive?.id, `${item.id} defines live ItemEffectSystem passive`);
    foundLevels.add(item.requiredLevel!);
  }
  for (const el of ALL_ELEMENTS) {
    assert.ok(foundElements.has(el), `All 9 canonical elements represented on equipment innateElement (missing ${el})`);
  }
  assert.ok(foundLevels.size >= 10, `Diverse requiredLevel progression steps across arsenal (${foundLevels.size} distinct levels)`);

  // 2. Complete Ranger Tier 2, 3, 4, 5 Bow + Crossbow + 4-Slot Progression Coverage
  const rangerSubtypesInArsenal = new Set<RangerWeaponSubtype>();
  for (const it of Object.values(RANGER_ARSENAL_ITEMS)) {
    if (it.rangerSpec) rangerSubtypesInArsenal.add(it.rangerSpec.subtype);
  }
  assert.equal(rangerSubtypesInArsenal.size, 8, "RANGER_ARSENAL_ITEMS covers all 8 bow & crossbow subtypes");

  for (const tier of [2, 3, 4, 5] as ItemTier[]) {
    const tierRangerWpns = Object.values(ITEMS).filter(
      (it) => it.category === "equipment" && it.slot === "weapon" && it.tier === tier && it.requiredClass === "chroma_ranger"
    );
    const bows = tierRangerWpns.filter((it) => it.rangerSpec?.family === "bow");
    const crossbows = tierRangerWpns.filter((it) => it.rangerSpec?.family === "crossbow");
    assert.ok(bows.length >= 2, `Ranger Tier ${tier} has >= 2 Bows (found ${bows.length})`);
    assert.ok(crossbows.length >= 2, `Ranger Tier ${tier} has >= 2 Crossbows (found ${crossbows.length})`);

    for (const slot of ["weapon", "helmet", "armor", "accessory"] as EquipSlot[]) {
      const fit = Object.values(ITEMS).filter(
        (it) => it.category === "equipment" && it.slot === slot && it.tier === tier && canClassEquip(it, "chroma_ranger")
      );
      assert.ok(fit.length >= 1, `Ranger Tier ${tier} has equippable ${slot}`);
    }
  }
  // Specifically verify Ranger now has dedicated class-locked Tier 3 Helmet & Tier 3 Armor
  assert.equal(ITEMS.ars_hlm_crystal_hawkeye.tier, 3);
  assert.equal(ITEMS.ars_hlm_crystal_hawkeye.requiredClass, "chroma_ranger");
  assert.equal(ITEMS.ars_arm_windrunner_jerkin.tier, 3);
  assert.equal(ITEMS.ars_arm_windrunner_jerkin.requiredClass, "chroma_ranger");

  // 3. Zero Orphaned T2-T5 Equipment in ENEMY_DROP_TABLES + Merchant Shop + Forge + Gacha Coverage
  const droppedIds = new Set<string>();
  for (const tbl of Object.values(ENEMY_DROP_TABLES)) {
    for (const entry of [...(tbl.guaranteed ?? []), ...tbl.rolls]) {
      droppedIds.add(entry.itemId);
    }
  }
  const orphanedEquip = Object.values(ITEMS).filter(
    (it) =>
      it.category === "equipment" &&
      (it.tier ?? 1) >= 2 &&
      !it.isHidden &&
      !it.seasonalBannerId &&
      !it.eventOnly &&
      !droppedIds.has(it.id)
  );
  assert.deepEqual(
    orphanedEquip.map((i) => i.id),
    [],
    "Zero T2-T5 non-hidden/non-seasonal/non-event equipment items missing from ENEMY_DROP_TABLES"
  );

  for (const shopId of [
    "wpn_emerald_recurve",
    "wpn_scout_light_crossbow",
    "ars_wpn_verdant_thornbow",
    "ars_wpn_tidal_bolter",
    "wpn_frost_longbow",
    "wpn_volt_repeating_crossbow",
    "ars_wpn_stormfeather_bow",
    "ars_hlm_crystal_hawkeye",
    "ars_arm_windrunner_jerkin",
    "chp_quiver_feather",
  ]) {
    assert.ok(MERCHANT_STOCK.includes(shopId), `MERCHANT_STOCK includes Ranger T2/T3 item ${shopId}`);
    assert.ok((ITEMS[shopId].buyPrice ?? 0) >= ITEMS[shopId].sellPrice, `${shopId} has valid buyPrice >= sellPrice`);
  }

  for (const craftTarget of [
    "wpn_emerald_recurve",
    "wpn_scout_light_crossbow",
    "ars_wpn_verdant_thornbow",
    "ars_wpn_tidal_bolter",
    "wpn_frost_longbow",
    "wpn_volt_repeating_crossbow",
    "ars_wpn_stormfeather_bow",
    "ars_wpn_venom_repeater",
    "ars_hlm_crystal_hawkeye",
    "ars_arm_windrunner_jerkin",
    "chp_quiver_feather",
    "wpn_blaze_elem_bow",
    "wpn_amber_heavy_crossbow",
    "ars_wpn_magma_siegebow",
    "ars_wpn_void_arbalest",
    "hlm_deadeye_monocle",
    "arm_galeforce_brigandine",
    "ars_wpn_glacial_starbow",
  ]) {
    assert.ok(FORGE_RECIPES.some((r) => r.resultDefId === craftTarget), `FORGE_RECIPES crafts ${craftTarget}`);
  }
  assert.equal(
    FORGE_RECIPES.some((r) => r.resultDefId === "ars_wpn_spectrum_ballista"),
    false,
    "dropOnly ars_wpn_spectrum_ballista is never craftable"
  );
  assert.ok(
    GACHA_BANNERS.every((b) => b.pool.every((p) => Boolean(ITEMS[p.itemId]))),
    "All enriched Gacha banner pool entries resolve in ITEMS"
  );

  // 4. Live Combat Simulation: Innate Element at +0, +5 Infused Override, 3-Piece Sets & New Passives
  const makeSim = (classId: ClassId, level = 25) => {
    const g = new PixTelOpenWorldGame(makeMockCanvas() as HTMLCanvasElement, {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    g.startNewGame(classId, false, `Ars_${classId}`, false);
    g.player.level = level;
    g.discoveredMapIds.add("meadow");
    g.fastTravelToMap("meadow");
    const ctx = (g as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext();
    return { g, ctx };
  };

  // 4a. Knight innateElement ("volt") at +0 on N2/N3, overridden by +5 infusedElement ("void")
  {
    const { g, ctx } = makeSim("prism_knight");
    const mob = g.spawner.enemies[0]!;
    mob.x = g.player.x + 26;
    mob.y = g.player.y;
    mob.hp = 20000;
    mob.maxHp = 20000;
    mob.element = null;
    const sword = createItemInstance("ars_wpn_knight_stormblade", 1, 0);
    g.inv.bag.push(sword);
    assert.equal(g.inv.equipFromBag(sword.uid, "prism_knight", g.player.level).ok, true);
    g.recalcPlayerStats(false);

    g.player.aimAngle = 0;
    g.player.comboStep = 1; // N2 applies innateElement at +0!
    g.player.atkCd = 0;
    g.combat.performPrimaryAttack(ctx);
    assert.equal(mob.element, "volt", "+0 ars_wpn_knight_stormblade applies innate volt element on N2");

    // Upgrade to +5 with void infusion -> overrides innate volt!
    g.inv.equipment.weapon!.enhanceLevel = 5;
    g.inv.equipment.weapon!.infusedElement = "void";
    mob.element = null;
    mob.elementTime = 0;
    g.player.comboStep = 2; // N3 finisher
    g.player.atkCd = 0;
    g.combat.performPrimaryAttack(ctx);
    assert.equal(mob.element, "void", "+5 infusedElement ('void') overrides innateElement ('volt')");
  }

  // 4b. Ranger innateElement ("volt") at +0 vs +5 infusedElement ("fire") on N3 finisher + chain_lightning
  {
    const { g, ctx } = makeSim("chroma_ranger");
    const bow = createItemInstance("ars_wpn_stormfeather_bow", 1, 0);
    g.inv.bag.push(bow);
    assert.equal(g.inv.equipFromBag(bow.uid, "chroma_ranger", g.player.level).ok, true);
    g.recalcPlayerStats(false);

    g.projectiles.length = 0;
    g.player.comboStep = 0;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    g.combat.performPrimaryAttack(ctx);
    assert.equal(g.projectiles[0]?.element, "volt", "+0 Stormfeather Bow fires volt arrow on N1");

    // Enhance to +5 infused "fire": N1 keeps innate "volt", N3 finisher fires infused "fire"!
    g.inv.equipment.weapon!.enhanceLevel = 5;
    g.inv.equipment.weapon!.infusedElement = "fire";
    g.projectiles.length = 0;
    g.player.comboStep = 0;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    g.combat.performPrimaryAttack(ctx);
    assert.equal(g.projectiles[0]?.element, "volt", "+5 infused bow keeps innate volt on N1 for self-reaction");

    g.projectiles.length = 0;
    g.player.comboStep = 2;
    g.player.atkCd = 0;
    g.player.nextAttackTime = 0;
    g.combat.performPrimaryAttack(ctx);
    assert.equal(g.projectiles[0]?.element, "fire", "+5 infused bow fires infused fire on N3 finisher");
  }

  // 4c. 3-Piece Set Activation & Aura Effects (set_tempest_tide & set_frost_void) + Arsenal Passives
  {
    const { g, ctx } = makeSim("chroma_ranger");
    for (const id of ["ars_hlm_tidecaller_circlet", "ars_arm_stormscale_coat", "ars_rng_cyclone_band"]) {
      const inst = createItemInstance(id, 1, 0);
      g.inv.bag.push(inst);
      assert.equal(g.inv.equipFromBag(inst.uid, "chroma_ranger", g.player.level).ok, true);
    }
    const bow = createItemInstance("ars_wpn_venom_repeater", 1, 0);
    g.inv.bag.push(bow);
    assert.equal(g.inv.equipFromBag(bow.uid, "chroma_ranger", g.player.level).ok, true);
    g.recalcPlayerStats(false);

    const tempestSet = g.inv.getActiveSetBonuses("chroma_ranger").find((s) => s.def.id === "set_tempest_tide");
    assert.ok(tempestSet && tempestSet.twoActive && tempestSet.threeActive, "set_tempest_tide 3/3 active");

    const m1 = g.spawner.enemies[0]!;
    const m2 = g.spawner.enemies[1]!;
    m1.x = g.player.x + 30;
    m1.y = g.player.y;
    m1.hp = 20000;
    m1.maxHp = 20000;
    m2.x = g.player.x + 48;
    m2.y = g.player.y + 12;
    m2.hp = 20000;
    m2.maxHp = 20000;

    // Tick 1.5s -> activates set_tempest_tide aura color & zaps nearest enemy
    g.combat.update(ctx, 1.5);
    assert.equal(g.player.activeSetAuraColor, ALL_SET_BONUSES.set_tempest_tide.threePieceAuraColor);
    assert.ok(m1.hp < 20000, "set_tempest_tide 3/3 aura zaps nearby enemy");

    // Dash -> gale_stride grants speedBuffTime & quickstepBuffTime for Ranger
    g.player.speedBuffTime = 0;
    g.player.quickstepBuffTime = 0;
    g.player.dashCd = 0;
    g.combat.performDash(ctx, 1, 0);
    assert.ok(g.player.speedBuffTime >= 2.0, "gale_stride grants +28% speed buff on dash");
    assert.ok((g.player.quickstepBuffTime ?? 0) >= 1.5, "gale_stride empowers Ranger Quickstep shot");

    // 2 hits with ars_wpn_venom_repeater -> venom_corrosion applies poisonTime & vulnTime; crit -> volt_cd_refund reduces skillCd
    g.player.skillCd = 4.0;
    m1.poisonTime = 0;
    m1.vulnTime = 0;
    g.combat.damageEnemy(ctx, m1, 40, false, "hit-poison");
    g.combat.damageEnemy(ctx, m1, 40, true, "hit-poison");
    assert.ok(m1.poisonTime >= 3.0 && m1.vulnTime >= 2.0, "venom_corrosion applies poison & armor corrosion on 2nd hit");
    assert.ok(g.player.skillCd <= 3.3, "volt_cd_refund reduces [E] cooldown on crit");

    // Taking damage -> static_retaliation stuns & applies critVulnTime to nearby attacker
    g.player.perfectDashWindow = 0;
    g.player.dashing = 0;
    g.player.invuln = 0;
    m1.stunTime = 0;
    m1.critVulnTime = 0;
    g.combat.damagePlayer(ctx, 25, m1.x, m1.y);
    assert.ok(m1.stunTime >= 0.7 && m1.critVulnTime >= 2.5, "static_retaliation stuns & exposes attacker");
  }

  // 4d. Frost-Void 3/3 Set (permafrost_aura + void_aegis_strike + shatter_ambush) + Glacial Starbow frost_starfall + Void Arbalest void_implosion + Spectrum Ballista prism_split_shot
  {
    const { g, ctx } = makeSim("chroma_ranger");
    for (const id of ["ars_hlm_permafrost_crown", "ars_arm_abyssal_carapace", "ars_rng_singularity_loop"]) {
      const inst = createItemInstance(id, 1, 0);
      g.inv.bag.push(inst);
      assert.equal(g.inv.equipFromBag(inst.uid, "chroma_ranger", g.player.level).ok, true);
    }
    const starbow = createItemInstance("ars_wpn_glacial_starbow", 1, 0);
    g.inv.bag.push(starbow);
    assert.equal(g.inv.equipFromBag(starbow.uid, "chroma_ranger", g.player.level).ok, true);
    g.recalcPlayerStats(false);

    const m1 = g.spawner.enemies[0]!;
    const m2 = g.spawner.enemies[1]!;
    m1.x = g.player.x + 32;
    m1.y = g.player.y;
    m1.hp = 30000;
    m1.maxHp = 30000;
    m1.slowTime = 0;
    m2.x = g.player.x + 62;
    m2.y = g.player.y;
    m2.hp = 30000;
    m2.maxHp = 30000;

    // 1.3s update (13 × 0.1s frames) -> permafrost_aura + set_frost_void 3/3 chills m1
    m1.spd = 0;
    for (let i = 0; i < 13; i++) g.combat.update(ctx, 0.1);
    assert.equal(g.player.activeSetAuraColor, ALL_SET_BONUSES.set_frost_void.threePieceAuraColor);
    assert.ok(m1.slowTime >= 2.0, "permafrost_aura chills nearby enemy");

    // 4 hits (with crit on hit 1) -> triggers shatter_ambush (vs slowed m1), frost_starfall (on crit, slowing m2 within 60px), and void_aegis_strike (shield on 4th hit)
    m2.slowTime = 0;
    g.combat.damageEnemy(ctx, m1, 60, true, "ice-shatter");
    g.combat.damageEnemy(ctx, m1, 60, false, "ice-shatter");
    g.combat.damageEnemy(ctx, m1, 60, false, "ice-shatter");
    g.combat.damageEnemy(ctx, m1, 60, false, "ice-shatter");
    assert.ok(m2.slowTime >= 3.0, "frost_starfall AoE chills secondary target on crit");
    assert.ok((g.player.shieldHp ?? 0) > 0, "void_aegis_strike grants Void Shield on 4th hit");

    // Swap to ars_wpn_void_arbalest -> 3rd hit triggers void_implosion (disruptTime >= 2.0)
    const voidArb = createItemInstance("ars_wpn_void_arbalest", 1, 0);
    g.inv.bag.push(voidArb);
    g.inv.equipFromBag(voidArb.uid, "chroma_ranger", g.player.level);
    g.recalcPlayerStats(false);
    m1.disruptTime = 0;
    for (let i = 0; i < 3; i++) g.combat.damageEnemy(ctx, m1, 70, false, "explode-void");
    assert.ok(m1.disruptTime >= 2.0, "void_implosion applies Void disrupt on 3rd hit");

    // Swap to ars_wpn_spectrum_ballista -> 3rd hit splits prism damage onto m2
    const ballista = createItemInstance("ars_wpn_spectrum_ballista", 1, 0);
    g.inv.bag.push(ballista);
    g.inv.equipFromBag(ballista.uid, "chroma_ranger", g.player.level);
    g.recalcPlayerStats(false);
    const m2BeforeSplit = m2.hp;
    for (let i = 0; i < 3; i++) g.combat.damageEnemy(ctx, m1, 80, false, "crit-gold");
    assert.ok(m2.hp < m2BeforeSplit, "prism_split_shot refracts Prism damage to nearby enemies on 3rd hit");
  }

  return "PASS · Suite 49: v4.4.3 Elemental Arsenal (26 Multi-Element Lv.4-24 Items, Full Ranger T2-T5 Bows/Crossbows/T3 Gear, Zero Orphaned Drops, Innate Elements & 15 Live Passives)";
}
