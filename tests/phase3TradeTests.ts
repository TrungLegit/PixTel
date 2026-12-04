import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { basename } from "node:path";
import { createItemInstance } from "../src/data/items";
import type { SaveDataV2, SaveDataV3 } from "../src/data/types";
import {
  MIN_TRADE_LEVEL,
  TRADE_MAX_DISTANCE_PX,
  TRADE_MAX_GOLD,
  TRADE_MAX_SLOTS_PER_SIDE,
  TRADE_RECONNECT_GRACE_MS,
  isItemTradable,
  validateTradeTransfer,
  type TradeAuthoritativeSaveSync,
  type TradeSessionSnapshot,
} from "../src/systems/tradeRules";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import {
  InMemoryTradePresence,
  MemoryTradeStore,
  SupabaseTradeStore,
  TradeService,
  TradeServiceError,
  type TradePlayerContext,
  type TradeServiceEvent,
} from "../server/tradeService";
import {
  TradeClient,
  type TradeClientErrorState,
  type TradeWsClientMsg,
} from "../src/net/tradeClient";

function makeTestSave(
  overrides: {
    level?: number;
    gold?: number;
    bagCapacity?: number;
    backpackTier?: number;
    bag?: SaveDataV2["bag"];
    equipment?: SaveDataV2["equipment"];
    stash?: SaveDataV2["stash"];
  } = {}
): SaveDataV3 {
  const raw: SaveDataV2 = {
    version: 3,
    savedAt: 1_700_000_000_000,
    mapId: "town",
    classId: "prism_knight",
    player: {
      name: "TestHero",
      x: 1200,
      y: 1200,
      hp: 150,
      level: overrides.level ?? 5,
      xp: 0,
      xpNext: 200,
      gold: overrides.gold ?? 500,
      overdrive: 0,
      respawnWaypointId: "wp_town",
    },
    equipment: overrides.equipment ?? {},
    bag: overrides.bag ?? [],
    bagCapacity: overrides.bagCapacity ?? 40,
    backpackTier: overrides.backpackTier ?? 0,
    stash: overrides.stash ?? [],
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    quests: {},
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0 },
  };
  const cleaned = sanitizeSaveData(raw);
  assert.ok(cleaned, "Test save must sanitize cleanly");
  return cleaned;
}

function makePlayerContext(
  userId: string,
  username: string,
  overrides: Partial<TradePlayerContext> = {}
): TradePlayerContext {
  return {
    userId,
    username,
    isGuest: false,
    serverId: "aethel-1",
    mapId: "town",
    instanceId: "town:1",
    x: 1200,
    y: 1200,
    level: 5,
    downed: false,
    inCombat: false,
    bossActive: false,
    connected: true,
    blockedUserIds: new Set<string>(),
    characterSlot: 1,
    ...overrides,
  };
}

function setupTradeHarness(initialNow = 1_700_000_100_000) {
  let nowMs = initialNow;
  const store = new MemoryTradeStore();
  const presence = new InMemoryTradePresence();
  const events: TradeServiceEvent[] = [];
  const service = new TradeService({
    store,
    presence,
    clock: () => nowMs,
    onEvent: (event) => events.push(event),
  });
  return {
    store,
    presence,
    service,
    events,
    getNow: () => nowMs,
    advanceTime: (deltaMs: number) => {
      nowMs += deltaMs;
      return nowMs;
    },
  };
}

function assertTradeRules() {
  assert.equal(MIN_TRADE_LEVEL, 3);
  assert.equal(TRADE_MAX_DISTANCE_PX, 96);
  assert.equal(TRADE_RECONNECT_GRACE_MS, 30_000);
  assert.equal(TRADE_MAX_SLOTS_PER_SIDE, 12);

  // Blocked items
  assert.equal(isItemTradable("wpn_meadow_edge", { isEquipped: true }).tradable, false);
  assert.equal(isItemTradable("hid_craft_prism_blade").tradable, false);
  assert.equal(isItemTradable("wp_starfall_blade").tradable, false);
  assert.equal(isItemTradable("exo_wpn_blood_greatsword").tradable, false);
  assert.equal(isItemTradable("b1_wpn_chrono_disruptor").tradable, false);
  assert.equal(isItemTradable("sea_wpn_spring_katana").tradable, false);
  assert.equal(isItemTradable("key_season_spring").tradable, false);
  assert.equal(isItemTradable("key_season_eclipse").tradable, false);

  // Unenhanced starter weapons are blocked; enhanced or infused starter weapons are tradable
  for (const starterId of ["wpn_starter", "wpn_apprentice_staff", "wpn_rust_daggers", "wpn_scrap_pistol"]) {
    assert.equal(isItemTradable(starterId).tradable, false, `Unenhanced ${starterId} must be untradable`);
    const unenhanced = createItemInstance(starterId, 1, 0);
    assert.equal(isItemTradable(unenhanced).tradable, false);

    const enhanced = createItemInstance(starterId, 1, 1);
    assert.equal(isItemTradable(enhanced).tradable, true, `Enhanced ${starterId} should be tradable`);

    const infused = { ...createItemInstance(starterId, 1, 0), infusedElement: "fire" as const };
    assert.equal(isItemTradable(infused).tradable, true, `Infused ${starterId} should be tradable`);
  }

  // Normal items tradable
  assert.equal(isItemTradable("wpn_meadow_edge").tradable, true);
  assert.equal(isItemTradable("pot_hp").tradable, true);
  assert.equal(isItemTradable("mat_prism_shard").tradable, true);

  // Bag capacity (40..80, counting stack merges vs new slots)
  const potionSender = createItemInstance("pot_hp", 10, 0);
  const shardSender = createItemInstance("mat_prism_shard", 5, 0);
  const swordSender = createItemInstance("wpn_meadow_edge", 1, 3);
  const senderSave = makeTestSave({
    gold: 1_000,
    bag: [potionSender, shardSender, swordSender],
  });

  // Full 40-slot bag on receiver that ALREADY has pot_hp
  const fullBag: SaveDataV2["bag"] = [createItemInstance("pot_hp", 5, 0)];
  while (fullBag.length < 40) {
    fullBag.push(createItemInstance("arm_cloth", 1, 0));
  }
  const fullReceiver = makeTestSave({ gold: 0, bag: fullBag, bagCapacity: 40 });
  assert.equal(fullReceiver.bag.length, 40);

  // Merging pot_hp into full 40/40 bag needs 0 new slots -> valid!
  const mergeCheck = validateTradeTransfer({
    senderSave,
    receiverSave: fullReceiver,
    items: [{ uid: potionSender.uid, qty: 4 }],
    gold: 100,
  });
  assert.equal(mergeCheck.valid, true, "Stack merge into full bag must be allowed");
  assert.equal(mergeCheck.newSlotsRequired, 0);
  assert.equal(mergeCheck.normalizedItems[0]?.item.qty, 4);

  // Adding a new unstacked material or equipment into full 40/40 bag -> rejected!
  const newSlotFail = validateTradeTransfer({
    senderSave,
    receiverSave: fullReceiver,
    items: [{ uid: shardSender.uid, qty: 2 }],
    gold: 0,
  });
  assert.equal(newSlotFail.valid, false);

  const equipSlotFail = validateTradeTransfer({
    senderSave,
    receiverSave: fullReceiver,
    items: [{ uid: swordSender.uid, qty: 1 }],
    gold: 0,
  });
  assert.equal(equipSlotFail.valid, false);

  // Expanded backpack (80 slots) accepts
  const expandedReceiver = makeTestSave({
    bag: fullBag,
    backpackTier: 4,
    bagCapacity: 80,
  });
  const expandedOk = validateTradeTransfer({
    senderSave,
    receiverSave: expandedReceiver,
    items: [
      { uid: shardSender.uid, qty: 2 },
      { uid: swordSender.uid, qty: 1 },
    ],
    gold: 0,
  });
  assert.equal(expandedOk.valid, true);
  assert.equal(expandedOk.newSlotsRequired, 2);

  // Gold cap > 1_000_000_000 rejected
  const richSender = makeTestSave({ gold: TRADE_MAX_GOLD });
  const richReceiver = makeTestSave({ gold: 500 });
  const goldCapFail = validateTradeTransfer({
    senderSave: richSender,
    receiverSave: richReceiver,
    items: [],
    gold: TRADE_MAX_GOLD,
  });
  assert.equal(goldCapFail.valid, false);

  // Duplicate uid and invalid qty rejected
  assert.equal(
    validateTradeTransfer({
      senderSave,
      receiverSave: expandedReceiver,
      items: [
        { uid: potionSender.uid, qty: 1 },
        { uid: potionSender.uid, qty: 1 },
      ],
      gold: 0,
    }).valid,
    false
  );
  assert.equal(
    validateTradeTransfer({
      senderSave,
      receiverSave: expandedReceiver,
      items: [{ uid: swordSender.uid, qty: 2 }],
      gold: 0,
    }).valid,
    false
  );
}

async function testHappyPathAndEscrowLifecycle() {
  const { store, presence, service, events } = setupTradeHarness();
  const aliceId = randomUUID();
  const bobId = randomUUID();

  const aliceSword = {
    ...createItemInstance("wpn_meadow_edge", 1, 7),
    infusedElement: "chroma" as const,
    bonusStats: { atk: 12, critRate: 5 },
    pityBonus: 10,
  };
  const alicePotions = createItemInstance("pot_hp", 10, 0);
  const bobArmor = createItemInstance("arm_quartz_plate", 1, 4);

  store.setSave(aliceId, makeTestSave({ level: 10, gold: 1000, bag: [aliceSword, alicePotions] }), 1);
  store.setSave(bobId, makeTestSave({ level: 12, gold: 400, bag: [bobArmor] }), 1);
  presence.upsert(makePlayerContext(aliceId, "Alice", { level: 10, x: 100, y: 100 }));
  presence.upsert(makePlayerContext(bobId, "Bob", { level: 12, x: 150, y: 120 }));

  const { session: invited } = await service.invite({ initiatorUserId: aliceId, partnerUserId: bobId });
  assert.equal(invited.status, "pending_invite");
  assert.equal(invited.escrowStatus, "none");

  const { session: accepted } = await service.respond({
    tradeId: invited.id,
    actorUserId: bobId,
    accept: true,
  });
  assert.equal(accepted.status, "negotiating");

  const { session: rev2 } = await service.setOffer({
    tradeId: invited.id,
    actorUserId: aliceId,
    items: [
      { uid: aliceSword.uid, qty: 1 },
      { uid: alicePotions.uid, qty: 4 },
    ],
    gold: 250,
  });
  assert.equal(rev2.offerRevision, 2);
  assert.equal(rev2.initiator.items[0]?.item.enhanceLevel, 7);
  assert.equal(rev2.initiator.items[0]?.item.infusedElement, "chroma");
  assert.deepEqual(rev2.initiator.items[0]?.item.bonusStats, { atk: 12, critRate: 5 });

  const { session: rev3 } = await service.setOffer({
    tradeId: invited.id,
    actorUserId: bobId,
    items: [{ uid: bobArmor.uid, qty: 1 }],
    gold: 100,
  });
  assert.equal(rev3.offerRevision, 3);

  // Alice locks -> items & gold move physically out of Alice's save into escrow!
  const aliceLock = await service.lockOffer({
    tradeId: invited.id,
    actorUserId: aliceId,
    expectedRevision: rev3.offerRevision,
  });
  assert.equal(aliceLock.session.escrowStatus, "partial");
  assert.equal(aliceLock.actorSave.player.gold, 750);
  assert.equal(aliceLock.actorSave.bag.length, 1);
  assert.equal(aliceLock.actorSave.bag[0].qty, 6);
  assert.equal(store.getHolding(invited.id, aliceId)?.status, "held");
  assert.equal(store.getHolding(invited.id, aliceId)?.gold, 250);

  // Bob locks -> escrow becomes locked
  const bobLock = await service.lockOffer({
    tradeId: invited.id,
    actorUserId: bobId,
    expectedRevision: rev3.offerRevision,
  });
  assert.equal(bobLock.session.status, "locked");
  assert.equal(bobLock.session.escrowStatus, "locked");
  assert.equal(bobLock.actorSave.player.gold, 300);
  assert.equal(bobLock.actorSave.bag.length, 0);

  // Alice confirms first -> waits for Bob
  const c1 = await service.confirmTrade({
    tradeId: invited.id,
    actorUserId: aliceId,
    expectedRevision: rev3.offerRevision,
    idempotencyKey: randomUUID(),
  });
  assert.equal(c1.settled, false);
  assert.equal(c1.session.initiator.confirmed, true);
  assert.equal(c1.session.partner.confirmed, false);

  // Bob confirms second -> atomic settle!
  const bobConfirmKey = randomUUID();
  const c2 = await service.confirmTrade({
    tradeId: invited.id,
    actorUserId: bobId,
    expectedRevision: rev3.offerRevision,
    idempotencyKey: bobConfirmKey,
  });
  assert.equal(c2.settled, true);
  assert.equal(c2.session.status, "completed");
  assert.equal(c2.session.escrowStatus, "settled");
  assert.ok(c2.session.settlementId);

  const finalAlice = await store.getSave(aliceId, 1);
  const finalBob = await store.getSave(bobId, 1);
  assert.ok(finalAlice && finalBob);

  // Alice: 1000 - 250 + 100 = 850G; has 6 potions + Bob's armor
  assert.equal(finalAlice.save.player.gold, 850);
  assert.equal(finalAlice.save.bag.find((b) => b.defId === "pot_hp")?.qty, 6);
  assert.equal(finalAlice.save.bag.find((b) => b.defId === "arm_quartz_plate")?.enhanceLevel, 4);

  // Bob: 400 - 100 + 250 = 550G; has Alice's +7 chroma sword + 4 potions
  assert.equal(finalBob.save.player.gold, 550);
  const bobReceivedSword = finalBob.save.bag.find((b) => b.defId === "wpn_meadow_edge");
  assert.ok(bobReceivedSword);
  assert.equal(bobReceivedSword.enhanceLevel, 7);
  assert.equal(bobReceivedSword.infusedElement, "chroma");
  assert.deepEqual(bobReceivedSword.bonusStats, { atk: 12, critRate: 5 });
  assert.equal(finalBob.save.bag.find((b) => b.defId === "pot_hp")?.qty, 4);

  assert.equal(store.getHolding(invited.id, aliceId)?.status, "settled");
  assert.equal(store.getHolding(invited.id, bobId)?.status, "settled");

  // Idempotency replay returns same settled outcome without duplicating items/gold
  const replay = await service.confirmTrade({
    tradeId: invited.id,
    actorUserId: bobId,
    expectedRevision: rev3.offerRevision,
    idempotencyKey: bobConfirmKey,
  });
  assert.equal(replay.settled, true);
  assert.equal((await store.getSave(aliceId, 1))?.save.player.gold, 850);
  assert.equal((await store.getSave(bobId, 1))?.save.player.gold, 550);

  // Reusing same key with different payload rejects 409
  await assert.rejects(
    () =>
      service.confirmTrade({
        tradeId: invited.id,
        actorUserId: bobId,
        expectedRevision: rev3.offerRevision + 1,
        idempotencyKey: bobConfirmKey,
      }),
    (err: unknown) => err instanceof TradeServiceError && err.statusCode === 409
  );

  assert.ok(events.some((e) => e.type === "trade_completed"));
  assert.ok(events.some((e) => e.type === "authoritative_save_sync" && e.sync.reason === "trade_settled"));
}

async function testMidFlightSettlementRollback() {
  const { store, presence, service } = setupTradeHarness();
  const aliceId = randomUUID();
  const bobId = randomUUID();
  const sword = createItemInstance("wpn_quartz_reaver", 1, 5);
  const ore = createItemInstance("mat_iron_ore", 12, 0);

  store.setSave(aliceId, makeTestSave({ level: 8, gold: 600, bag: [sword] }), 1);
  store.setSave(bobId, makeTestSave({ level: 8, gold: 300, bag: [ore] }), 1);
  presence.upsert(makePlayerContext(aliceId, "Alice", { level: 8 }));
  presence.upsert(makePlayerContext(bobId, "Bob", { level: 8 }));

  const { session: s0 } = await service.invite({ initiatorUserId: aliceId, partnerUserId: bobId });
  await service.respond({ tradeId: s0.id, actorUserId: bobId, accept: true });
  await service.setOffer({ tradeId: s0.id, actorUserId: aliceId, items: [{ uid: sword.uid, qty: 1 }], gold: 200 });
  const { session: s1 } = await service.setOffer({
    tradeId: s0.id,
    actorUserId: bobId,
    items: [{ uid: ore.uid, qty: 10 }],
    gold: 50,
  });

  await service.lockOffer({ tradeId: s0.id, actorUserId: aliceId, expectedRevision: s1.offerRevision });
  await service.lockOffer({ tradeId: s0.id, actorUserId: bobId, expectedRevision: s1.offerRevision });

  await service.confirmTrade({
    tradeId: s0.id,
    actorUserId: aliceId,
    expectedRevision: s1.offerRevision,
    idempotencyKey: randomUUID(),
  });

  // Inject simulated DB failure right AFTER crediting initiator (halfway through settlement!)
  store.setFaultHook((stage) => {
    if (stage === "after_initiator_credit") {
      throw new Error("Simulated mid-flight DB connection drop");
    }
  });

  await assert.rejects(
    () =>
      service.confirmTrade({
        tradeId: s0.id,
        actorUserId: bobId,
        expectedRevision: s1.offerRevision,
        idempotencyKey: randomUUID(),
      }),
    /Simulated mid-flight DB connection drop/
  );

  // Verify full atomic rollback: zero dupe, zero loss!
  const aliceMid = await store.getSave(aliceId, 1);
  const bobMid = await store.getSave(bobId, 1);
  assert.equal(aliceMid?.save.player.gold, 400);
  assert.equal(aliceMid?.save.bag.length, 0);
  assert.equal(bobMid?.save.player.gold, 250);
  assert.equal(bobMid?.save.bag.length, 1);
  assert.equal(bobMid?.save.bag[0]?.qty, 2);

  const sessionAfterFail = await service.getSession(s0.id);
  assert.equal(sessionAfterFail?.status, "locked");
  assert.equal(sessionAfterFail?.escrowStatus, "locked");
  assert.equal(store.getHolding(s0.id, aliceId)?.status, "held");
  assert.equal(store.getHolding(s0.id, bobId)?.status, "held");

  // Cancelling after failed settlement refunds 100% of escrowed items & gold
  store.setFaultHook(null);
  const cancelled = await service.cancelTrade({
    tradeId: s0.id,
    actorUserId: aliceId,
    reason: "abort_after_error",
  });
  assert.equal(cancelled.session.status, "cancelled");
  assert.equal(cancelled.session.escrowStatus, "refunded");

  const aliceRestored = await store.getSave(aliceId, 1);
  const bobRestored = await store.getSave(bobId, 1);
  assert.equal(aliceRestored?.save.player.gold, 600);
  assert.equal(aliceRestored?.save.bag.length, 1);
  assert.equal(aliceRestored?.save.bag[0]?.defId, "wpn_quartz_reaver");
  assert.equal(bobRestored?.save.player.gold, 300);
  assert.equal(bobRestored?.save.bag.find((b) => b.defId === "mat_iron_ore")?.qty, 12);
}

async function testOfferChangeRaceAndAutoUnlock() {
  const { store, presence, service } = setupTradeHarness();
  const aliceId = randomUUID();
  const bobId = randomUUID();
  const sword = createItemInstance("wpn_meadow_edge", 1, 2);

  store.setSave(aliceId, makeTestSave({ level: 6, gold: 500, bag: [sword] }), 1);
  store.setSave(bobId, makeTestSave({ level: 6, gold: 500, bag: [] }), 1);
  presence.upsert(makePlayerContext(aliceId, "Alice", { level: 6 }));
  presence.upsert(makePlayerContext(bobId, "Bob", { level: 6 }));

  const { session: inv } = await service.invite({ initiatorUserId: aliceId, partnerUserId: bobId });
  await service.respond({ tradeId: inv.id, actorUserId: bobId, accept: true });
  const { session: s1 } = await service.setOffer({
    tradeId: inv.id,
    actorUserId: aliceId,
    items: [{ uid: sword.uid, qty: 1 }],
    gold: 100,
  });

  // Alice locks rev 2 -> Alice's sword & 100G enter escrow
  await service.lockOffer({ tradeId: inv.id, actorUserId: aliceId, expectedRevision: s1.offerRevision });
  assert.equal((await store.getSave(aliceId, 1))?.save.player.gold, 400);

  // Concurrently Bob edits Bob's offer while Alice tries to confirm or Bob tries stale lock
  const { session: sUpdated } = await service.setOffer({
    tradeId: inv.id,
    actorUserId: bobId,
    items: [],
    gold: 50,
  });
  assert.equal(sUpdated.offerRevision, s1.offerRevision + 1);
  assert.equal(sUpdated.initiator.locked, false, "Offer edit must auto-unlock initiator");
  assert.equal(sUpdated.partner.locked, false, "Offer edit must auto-unlock partner");
  assert.equal(sUpdated.initiator.confirmed, false);
  assert.equal(sUpdated.partner.confirmed, false);
  assert.equal(sUpdated.escrowStatus, "none");

  // Alice's escrowed sword & 100G were refunded cleanly to Alice!
  const alicePostEdit = await store.getSave(aliceId, 1);
  assert.equal(alicePostEdit?.save.player.gold, 500);
  assert.equal(alicePostEdit?.save.bag.length, 1);

  // Stale lock with old expectedRevision fails 409!
  await assert.rejects(
    () =>
      service.lockOffer({
        tradeId: inv.id,
        actorUserId: bobId,
        expectedRevision: s1.offerRevision,
      }),
    (err: unknown) => err instanceof TradeServiceError && err.statusCode === 409 && err.code === "trade_revision_mismatch"
  );

  // Concurrent race: both locked at rev 3, then Alice runs bait-and-switch setOffer while Bob sends confirmTrade
  await service.lockOffer({ tradeId: inv.id, actorUserId: aliceId, expectedRevision: sUpdated.offerRevision });
  await service.lockOffer({ tradeId: inv.id, actorUserId: bobId, expectedRevision: sUpdated.offerRevision });

  const [editResult, confirmResult] = await Promise.allSettled([
    service.setOffer({ tradeId: inv.id, actorUserId: aliceId, items: [], gold: 0 }),
    service.confirmTrade({
      tradeId: inv.id,
      actorUserId: bobId,
      expectedRevision: sUpdated.offerRevision,
      idempotencyKey: randomUUID(),
    }),
  ]);
  // Either edit ran first (confirm rejected 409/not_locked) or confirm ran first (confirm only marked bob confirmed, then edit unlocked both) -> trade MUST NOT settle!
  assert.equal(editResult.status, "fulfilled");
  const afterRace = await service.getSession(inv.id);
  assert.notEqual(afterRace?.status, "completed");
  assert.equal(afterRace?.initiator.locked, false);
  assert.equal(afterRace?.partner.locked, false);
  if (confirmResult.status === "fulfilled") {
    assert.equal(confirmResult.value.settled, false);
  }
}

async function testPreconditionRejections() {
  const { store, presence, service } = setupTradeHarness();
  const aliceId = randomUUID();
  const bobId = randomUUID();
  const hiddenSword = createItemInstance("hid_craft_prism_blade", 1, 0);
  const exoticSword = createItemInstance("exo_wpn_blood_greatsword", 1, 0);
  const equippedSword = createItemInstance("wpn_meadow_edge", 1, 2);
  const validArmor = createItemInstance("arm_cloth", 1, 0);

  store.setSave(
    aliceId,
    makeTestSave({
      level: 5,
      gold: 500,
      bag: [hiddenSword, exoticSword, validArmor],
      equipment: { weapon: equippedSword },
    }),
    1
  );
  store.setSave(bobId, makeTestSave({ level: 5, gold: 500, bag: [] }), 1);

  // Level < 3 rejected
  store.setSave(bobId, makeTestSave({ level: 2, gold: 500, bag: [] }), 1);
  presence.upsert(makePlayerContext(aliceId, "Alice", { level: 5 }));
  presence.upsert(makePlayerContext(bobId, "Bob", { level: 5 })); // even if presence spoofed lv5, save lv2 blocks!
  await assert.rejects(
    () => service.invite({ initiatorUserId: aliceId, partnerUserId: bobId }),
    (err: unknown) => err instanceof TradeServiceError && err.code === "trade_level_too_low"
  );

  // Restore lv5, test guest, blocked, distance > 96, combat, downed, bossActive, wrong instance
  store.setSave(bobId, makeTestSave({ level: 5, gold: 500, bag: [] }), 2);

  presence.upsert(makePlayerContext(bobId, "Bob", { isGuest: true }));
  await assert.rejects(
    () => service.invite({ initiatorUserId: aliceId, partnerUserId: bobId }),
    (err: unknown) => err instanceof TradeServiceError && err.code === "trade_guest_forbidden"
  );

  presence.upsert(makePlayerContext(bobId, "Bob", { blockedUserIds: new Set([aliceId]) }));
  await assert.rejects(
    () => service.invite({ initiatorUserId: aliceId, partnerUserId: bobId }),
    (err: unknown) => err instanceof TradeServiceError && err.code === "trade_blocked"
  );

  presence.upsert(makePlayerContext(bobId, "Bob", { x: 1200 + 97, y: 1200 }));
  await assert.rejects(
    () => service.invite({ initiatorUserId: aliceId, partnerUserId: bobId }),
    (err: unknown) => err instanceof TradeServiceError && err.code === "trade_too_far"
  );

  presence.upsert(makePlayerContext(bobId, "Bob", { x: 1200, y: 1200, inCombat: true }));
  await assert.rejects(
    () => service.invite({ initiatorUserId: aliceId, partnerUserId: bobId }),
    (err: unknown) => err instanceof TradeServiceError && err.code === "trade_in_combat"
  );

  presence.upsert(makePlayerContext(bobId, "Bob", { x: 1200, y: 1200, downed: true }));
  await assert.rejects(
    () => service.invite({ initiatorUserId: aliceId, partnerUserId: bobId }),
    (err: unknown) => err instanceof TradeServiceError && err.code === "trade_downed"
  );

  presence.upsert(makePlayerContext(bobId, "Bob", { x: 1200, y: 1200, bossActive: true }));
  await assert.rejects(
    () => service.invite({ initiatorUserId: aliceId, partnerUserId: bobId }),
    (err: unknown) => err instanceof TradeServiceError && err.code === "trade_boss_active"
  );

  presence.upsert(makePlayerContext(bobId, "Bob", { instanceId: "town:2" }));
  await assert.rejects(
    () => service.invite({ initiatorUserId: aliceId, partnerUserId: bobId }),
    (err: unknown) => err instanceof TradeServiceError && err.code === "trade_wrong_instance"
  );

  // Valid invite, then reject untradable/equipped items & missing Idempotency-Key & bag-full
  presence.upsert(makePlayerContext(bobId, "Bob", { x: 1240, y: 1200, instanceId: "town:1" }));
  const { session } = await service.invite({ initiatorUserId: aliceId, partnerUserId: bobId });
  await service.respond({ tradeId: session.id, actorUserId: bobId, accept: true });

  for (const badItem of [hiddenSword, exoticSword, equippedSword]) {
    await assert.rejects(
      () =>
        service.setOffer({
          tradeId: session.id,
          actorUserId: aliceId,
          items: [{ uid: badItem.uid, qty: 1 }],
          gold: 0,
        }),
      (err: unknown) => err instanceof TradeServiceError && err.code === "trade_offer_invalid"
    );
  }

  // Fill Bob's bag to 40/40 -> Alice offering validArmor fails bag-full!
  const fullBag: SaveDataV2["bag"] = [];
  for (let i = 0; i < 40; i++) fullBag.push(createItemInstance("arm_cloth", 1, 0));
  store.setSave(bobId, makeTestSave({ level: 5, gold: 500, bag: fullBag, bagCapacity: 40 }), 3);
  await assert.rejects(
    () =>
      service.setOffer({
        tradeId: session.id,
        actorUserId: aliceId,
        items: [{ uid: validArmor.uid, qty: 1 }],
        gold: 0,
      }),
    (err: unknown) => err instanceof TradeServiceError && err.code === "trade_offer_invalid"
  );

  // Missing UUID idempotency key on confirmTrade -> 400
  await assert.rejects(
    () =>
      service.confirmTrade({
        tradeId: session.id,
        actorUserId: aliceId,
        expectedRevision: 1,
        idempotencyKey: "not-a-uuid",
      }),
    (err: unknown) => err instanceof TradeServiceError && err.statusCode === 400
  );
}

async function testDisconnectRecoveryTimeoutAndCrashRecovery() {
  const { store, presence, service, getNow, advanceTime } = setupTradeHarness();
  const aliceId = randomUUID();
  const bobId = randomUUID();
  const sword = createItemInstance("wpn_meadow_edge", 1, 4);
  const boots = createItemInstance("bts_starter", 1, 1);

  store.setSave(aliceId, makeTestSave({ level: 6, gold: 800, bag: [sword] }), 1);
  store.setSave(bobId, makeTestSave({ level: 6, gold: 300, bag: [boots] }), 1);
  presence.upsert(makePlayerContext(aliceId, "Alice", { level: 6 }));
  presence.upsert(makePlayerContext(bobId, "Bob", { level: 6 }));

  const { session: inv } = await service.invite({ initiatorUserId: aliceId, partnerUserId: bobId });
  await service.respond({ tradeId: inv.id, actorUserId: bobId, accept: true });
  await service.setOffer({ tradeId: inv.id, actorUserId: aliceId, items: [{ uid: sword.uid, qty: 1 }], gold: 200 });
  const { session: offerRev } = await service.setOffer({
    tradeId: inv.id,
    actorUserId: bobId,
    items: [{ uid: boots.uid, qty: 1 }],
    gold: 50,
  });

  await service.lockOffer({ tradeId: inv.id, actorUserId: aliceId, expectedRevision: offerRev.offerRevision });
  await service.lockOffer({ tradeId: inv.id, actorUserId: bobId, expectedRevision: offerRev.offerRevision });

  // Bob disconnects -> 30s grace window starts, escrow stays held
  presence.upsert(makePlayerContext(bobId, "Bob", { level: 6, connected: false }));
  const dcSession = await service.handleDisconnect(bobId);
  assert.equal(dcSession?.partner.connected, false);
  assert.equal(dcSession?.disconnectDeadlineAt, getNow() + TRADE_RECONNECT_GRACE_MS);

  // Confirming while partner disconnected fails cleanly
  await assert.rejects(
    () =>
      service.confirmTrade({
        tradeId: inv.id,
        actorUserId: aliceId,
        expectedRevision: offerRev.offerRevision,
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof TradeServiceError && err.code === "trade_player_disconnected"
  );

  // Bob reconnects at +15s -> grace window cleared
  advanceTime(15_000);
  presence.upsert(makePlayerContext(bobId, "Bob", { level: 6, connected: true }));
  const rcSession = await service.handleReconnect(bobId);
  assert.equal(rcSession?.partner.connected, true);
  assert.equal(rcSession?.disconnectDeadlineAt, null);

  // Bob disconnects again and times out after 30s -> sweepExpiredTrades refunds escrow!
  presence.upsert(makePlayerContext(bobId, "Bob", { level: 6, connected: false }));
  await service.handleDisconnect(bobId);
  advanceTime(29_999);
  assert.equal((await service.sweepExpiredTrades()).length, 0, "Should not expire before 30s");
  advanceTime(1);
  const expired = await service.sweepExpiredTrades();
  assert.equal(expired.length, 1);
  assert.equal(expired[0]?.status, "expired");
  assert.equal(expired[0]?.escrowStatus, "refunded");

  assert.equal((await store.getSave(aliceId, 1))?.save.player.gold, 800);
  assert.equal((await store.getSave(aliceId, 1))?.save.bag[0]?.defId, "wpn_meadow_edge");
  assert.equal((await store.getSave(bobId, 1))?.save.player.gold, 300);
  assert.equal((await store.getSave(bobId, 1))?.save.bag[0]?.defId, "bts_starter");

  // Crash recovery simulation: simulate server crashing mid-completing/locked
  presence.upsert(makePlayerContext(bobId, "Bob", { level: 6, connected: true }));
  const { session: inv2 } = await service.invite({ initiatorUserId: aliceId, partnerUserId: bobId });
  await service.respond({ tradeId: inv2.id, actorUserId: bobId, accept: true });
  const { session: s2 } = await service.setOffer({
    tradeId: inv2.id,
    actorUserId: aliceId,
    items: [{ uid: sword.uid, qty: 1 }],
    gold: 300,
  });
  await service.lockOffer({ tradeId: inv2.id, actorUserId: aliceId, expectedRevision: s2.offerRevision });

  // Simulate restart with a brand-new TradeService reading the persisted store
  const restartedService = new TradeService({ store, presence });
  const recovery = await restartedService.recoverIncompleteTrades();
  assert.equal(recovery.recoveredSessions, 1);
  assert.equal(recovery.refundedHoldings, 1);
  assert.equal((await store.getSave(aliceId, 1))?.save.player.gold, 800);
  assert.equal((await store.getSave(aliceId, 1))?.save.bag[0]?.defId, "wpn_meadow_edge");
  assert.equal((await restartedService.getSession(inv2.id))?.status, "expired");
  assert.equal((await restartedService.getSession(inv2.id))?.escrowStatus, "refunded");

  // Audit logs verify full trail
  const logs1 = await service.getAuditLogs(inv.id);
  const eventTypes1 = logs1.map((l) => l.eventType);
  assert.ok(eventTypes1.includes("trade_invited"));
  assert.ok(eventTypes1.includes("trade_accepted"));
  assert.ok(eventTypes1.includes("offer_updated"));
  assert.ok(eventTypes1.includes("escrow_locked"));
  assert.ok(eventTypes1.includes("player_disconnected"));
  assert.ok(eventTypes1.includes("player_reconnected"));
  assert.ok(eventTypes1.includes("escrow_refunded"));

  const history = await restartedService.getTradeHistory(aliceId, 20);
  assert.ok(history.some((entry) => entry.eventType === "crash_recovery_refund"));
}

async function testTradeClientWrapper() {
  const { store, presence, service, getNow, advanceTime } = setupTradeHarness();
  const aliceId = randomUUID();
  const bobId = randomUUID();
  const sword = createItemInstance("wpn_meadow_edge", 1, 3);

  store.setSave(aliceId, makeTestSave({ level: 5, gold: 500, bag: [sword] }), 1);
  store.setSave(bobId, makeTestSave({ level: 5, gold: 400, bag: [] }), 1);
  presence.upsert(makePlayerContext(aliceId, "Alice", { level: 5 }));
  presence.upsert(makePlayerContext(bobId, "Bob", { level: 5 }));

  const aliceSyncs: TradeAuthoritativeSaveSync[] = [];
  const bobSyncs: TradeAuthoritativeSaveSync[] = [];
  const bobRevisionChanges: Array<{ next: number; prev: number }> = [];
  const aliceErrors: TradeClientErrorState[] = [];
  const countdownValues: Array<number | null> = [];

  let aliceClient!: TradeClient;
  let bobClient!: TradeClient;

  const routeWs = (fromUserId: string, msg: TradeWsClientMsg): boolean => {
    void (async () => {
      try {
        if (msg.op === "trade_invite") {
          const { session } = await service.invite({
            initiatorUserId: fromUserId,
            partnerUserId: msg.partnerUserId!,
          });
          aliceClient.handleServerMessage({ op: "trade_state", requestId: msg.requestId, session });
          bobClient.handleServerMessage({ op: "trade_invite", session });
        } else if (msg.op === "trade_respond") {
          const { session } = await service.respond({
            tradeId: msg.tradeId,
            actorUserId: fromUserId,
            accept: msg.accept,
          });
          const packetOp = session.status === "cancelled" ? "trade_cancelled" : "trade_state";
          bobClient.handleServerMessage({ op: packetOp, requestId: msg.requestId, session });
          aliceClient.handleServerMessage({ op: packetOp, session });
        } else if (msg.op === "trade_set_offer") {
          const { session } = await service.setOffer({
            tradeId: msg.tradeId,
            actorUserId: fromUserId,
            items: msg.items,
            gold: msg.gold,
            expectedRevision: msg.expectedRevision,
          });
          const target = fromUserId === aliceId ? aliceClient : bobClient;
          const other = fromUserId === aliceId ? bobClient : aliceClient;
          target.handleServerMessage({ op: "trade_state", requestId: msg.requestId, session });
          other.handleServerMessage({ op: "trade_state", session });
        } else if (msg.op === "trade_lock") {
          const res = await service.lockOffer({
            tradeId: msg.tradeId,
            actorUserId: fromUserId,
            expectedRevision: msg.expectedRevision,
            idempotencyKey: msg.idempotencyKey,
          });
          const target = fromUserId === aliceId ? aliceClient : bobClient;
          const other = fromUserId === aliceId ? bobClient : aliceClient;
          target.handleServerMessage({
            op: "trade_save_sync",
            saveSync: {
              tradeId: msg.tradeId,
              save: res.actorSave,
              version: res.actorVersion,
              reason: "escrow_locked",
            },
          });
          target.handleServerMessage({ op: "trade_state", requestId: msg.requestId, session: res.session });
          other.handleServerMessage({ op: "trade_state", session: res.session });
        } else if (msg.op === "trade_confirm") {
          const res = await service.confirmTrade({
            tradeId: msg.tradeId,
            actorUserId: fromUserId,
            expectedRevision: msg.expectedRevision,
            idempotencyKey: msg.idempotencyKey,
          });
          const target = fromUserId === aliceId ? aliceClient : bobClient;
          const other = fromUserId === aliceId ? bobClient : aliceClient;
          if (res.settled && res.initiatorSave && res.partnerSave) {
            aliceClient.handleServerMessage({
              op: "trade_completed",
              ...(fromUserId === aliceId ? { requestId: msg.requestId } : {}),
              session: res.session,
              saveSync: {
                tradeId: msg.tradeId,
                save: res.initiatorSave,
                version: res.initiatorVersion!,
                reason: "trade_settled",
              },
            });
            bobClient.handleServerMessage({
              op: "trade_completed",
              ...(fromUserId === bobId ? { requestId: msg.requestId } : {}),
              session: res.session,
              saveSync: {
                tradeId: msg.tradeId,
                save: res.partnerSave,
                version: res.partnerVersion!,
                reason: "trade_settled",
              },
            });
          } else {
            target.handleServerMessage({ op: "trade_state", requestId: msg.requestId, session: res.session });
            other.handleServerMessage({ op: "trade_state", session: res.session });
          }
        }
      } catch (error) {
        const err = error instanceof TradeServiceError ? error : new TradeServiceError("Err", 500, "err");
        const target = fromUserId === aliceId ? aliceClient : bobClient;
        target.handleServerMessage({
          op: "trade_error",
          requestId: msg.requestId,
          status: err.statusCode,
          code: err.code,
          message: err.message,
        });
      }
    })();
    return true;
  };

  aliceClient = new TradeClient({
    currentUserId: aliceId,
    wsTransport: { isConnected: () => true, send: (m) => routeWs(aliceId, m) },
    countdownIntervalMs: 0,
    now: getNow,
    callbacks: {
      onError: (e) => aliceErrors.push(e),
      onAuthoritativeSaveSync: (s) => aliceSyncs.push(s),
      onDisconnectCountdown: (ms) => countdownValues.push(ms),
    },
  });

  const bobInvitedList: TradeSessionSnapshot[] = [];
  bobClient = new TradeClient({
    currentUserId: bobId,
    wsTransport: { isConnected: () => true, send: (m) => routeWs(bobId, m) },
    countdownIntervalMs: 0,
    now: getNow,
    callbacks: {
      onInviteReceived: (s) => {
        bobInvitedList.push(s);
      },
      onOfferRevisionChanged: (s, prev) => bobRevisionChanges.push({ next: s.offerRevision, prev }),
      onAuthoritativeSaveSync: (s) => bobSyncs.push(s),
    },
  });

  const s0 = await aliceClient.invite(bobId);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(bobInvitedList[0]?.id, s0.id);
  assert.equal(bobClient.getPendingInvite()?.id, s0.id);

  await bobClient.respond(s0.id, true);
  const s2 = await aliceClient.setOffer(s0.id, [{ uid: sword.uid, qty: 1 }], 0);
  assert.deepEqual(bobRevisionChanges, [{ next: 2, prev: 1 }]);

  await aliceClient.lockOffer(s0.id, s2.offerRevision);
  // Simulate stale lock error surfacing on Alice
  await assert.rejects(() => aliceClient.lockOffer(s0.id, 999), /trade|khóa|thay đổi|đã/i);
  assert.ok(aliceErrors.length >= 1);

  // Disconnect countdown tracking
  const dcSession = await service.handleDisconnect(bobId);
  assert.ok(dcSession);
  aliceClient.handleServerMessage({ op: "trade_state", session: dcSession });
  assert.equal(aliceClient.isPartnerDisconnected(), true);
  assert.equal(aliceClient.getDisconnectRemainingSec(), 30);
  advanceTime(12_000);
  assert.equal(aliceClient.getDisconnectRemainingSec(), 18);

  const rcSession = await service.handleReconnect(bobId);
  assert.ok(rcSession);
  aliceClient.handleServerMessage({ op: "trade_state", session: rcSession });
  assert.equal(aliceClient.isPartnerDisconnected(), false);
  assert.equal(aliceClient.getDisconnectRemainingMs(), null);
  assert.ok(countdownValues.some((v) => v === 30_000));

  await bobClient.lockOffer(s0.id, s2.offerRevision);
  await aliceClient.confirmTrade(s0.id, s2.offerRevision);
  const final = await bobClient.confirmTrade(s0.id, s2.offerRevision);
  assert.equal(final.settled, true);
  assert.equal(aliceSyncs.some((s) => s.reason === "trade_settled" && s.save.player.gold === 500), true);
  assert.equal(bobSyncs.some((s) => s.reason === "trade_settled" && s.save.bag[0]?.defId === "wpn_meadow_edge"), true);

  aliceClient.dispose();
  bobClient.dispose();

  // HTTP REST fallback + Bearer + Idempotency-Key + SaveSync verification
  const seenRequests: Array<{ url: string; auth: string | null; idempotency: string | null }> = [];
  const httpSyncs: TradeAuthoritativeSaveSync[] = [];
  const httpClient = new TradeClient({
    account: { accessToken: async () => "test-jwt-token" },
    currentUserId: aliceId,
    apiBase: "http://127.0.0.1:8787",
    preferWs: false,
    countdownIntervalMs: 0,
    callbacks: { onAuthoritativeSaveSync: (sync) => httpSyncs.push(sync) },
    fetchImpl: async (input, init) => {
      const url = input instanceof URL ? input.toString() : String(input);
      const headers = new Headers(init?.headers);
      seenRequests.push({
        url,
        auth: headers.get("Authorization"),
        idempotency: headers.get("Idempotency-Key"),
      });
      if (url.endsWith("/lock")) {
        return new Response(
          JSON.stringify({
            session: final.session,
            actorSave: makeTestSave({ gold: 250 }),
            actorVersion: 4,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ session: final.session }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });
  await httpClient.lockOffer(s0.id, 2);
  assert.equal(seenRequests[0]?.auth, "Bearer test-jwt-token");
  assert.ok(seenRequests[0]?.idempotency && seenRequests[0].idempotency.length >= 32);
  assert.equal(httpSyncs[0]?.reason, "escrow_locked");
  assert.equal(httpSyncs[0]?.version, 4);
  httpClient.dispose();
}

async function testSupabaseTradeStoreReplayAndAtomicCreate() {
  const rpcCalls: string[] = [];
  const initId = randomUUID();
  const partId = randomUUID();
  const tradeId = randomUUID();
  const mockSave = makeTestSave({ level: 6, gold: 400 });
  const mockSessionRow = {
    id: tradeId,
    server_id: "aethel-1",
    map_id: "town",
    instance_id: "town:1",
    initiator_id: initId,
    partner_id: partId,
    status: "locked",
    escrow_status: "locked",
    offer_revision: 1,
    initiator_offer: { items: [], gold: 100 },
    partner_offer: { items: [], gold: 50 },
    initiator_locked: true,
    partner_locked: true,
    initiator_confirmed: true,
    partner_confirmed: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    expires_at: null,
    disconnect_deadline_at: null,
  };

  const fakeClient = {
    from(table: string) {
      return {
        select() {
          return {
            eq() {
              return {
                eq() {
                  return {
                    maybeSingle: async () => ({
                      data: { save_json: mockSave, version: 2, updated_at: new Date().toISOString() },
                      error: null,
                    }),
                  };
                },
                maybeSingle: async () => ({ data: mockSessionRow, error: null }),
              };
            },
            in: async () => ({
              data: [
                { id: initId, username: "InitSupa" },
                { id: partId, username: "PartSupa" },
              ],
              error: null,
            }),
          };
        },
      };
    },
    async rpc(fnName: string) {
      rpcCalls.push(fnName);
      if (fnName === "create_trade_session_atomic") {
        return { data: { ...mockSessionRow, status: "pending_invite", escrow_status: "none" }, error: null };
      }
      if (fnName === "lock_trade_escrow_atomic") {
        return {
          data: {
            session: mockSessionRow,
            actorSave: mockSave,
            actorVersion: 3,
            idempotentReplay: true,
          },
          error: null,
        };
      }
      if (fnName === "settle_trade_escrow_atomic") {
        return {
          data: {
            settled: true,
            session: { ...mockSessionRow, status: "completed", escrow_status: "settled" },
            initiatorSave: mockSave,
            initiatorVersion: 4,
            partnerSave: mockSave,
            partnerVersion: 4,
            idempotentReplay: true,
          },
          error: null,
        };
      }
      if (fnName === "refund_trade_escrow_atomic") {
        return {
          data: {
            session: { ...mockSessionRow, status: "cancelled", escrow_status: "refunded" },
            refundedCount: 1,
            initiatorSave: mockSave,
            initiatorVersion: 3,
            idempotentReplay: true,
          },
          error: null,
        };
      }
      return { data: null, error: { message: "unexpected_rpc" } };
    },
  };

  const supaStore = new SupabaseTradeStore(fakeClient as never);
  const created = await supaStore.createSession(
    {
      id: tradeId,
      serverId: "aethel-1",
      mapId: "town",
      instanceId: "town:1",
      status: "pending_invite",
      escrowStatus: "none",
      offerRevision: 1,
      initiator: {
        userId: initId, username: "InitSupa", level: 6, items: [], gold: 0,
        locked: false, confirmed: false, connected: true, disconnectedAt: null, lastReadyRevision: 0,
      },
      partner: {
        userId: partId, username: "PartSupa", level: 6, items: [], gold: 0,
        locked: false, confirmed: false, connected: true, disconnectedAt: null, lastReadyRevision: 0,
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
      expiresAt: Date.now() + 30_000,
      disconnectDeadlineAt: null,
    },
    {
      id: randomUUID(),
      tradeId,
      actorUserId: initId,
      initiatorId: initId,
      partnerId: partId,
      eventType: "trade_invited",
      offerRevision: 1,
      escrowStatus: "none",
      details: {},
      createdAt: Date.now(),
    }
  );
  assert.equal(created.id, tradeId);
  assert.ok(rpcCalls.includes("create_trade_session_atomic"), "createSession uses race-safe create_trade_session_atomic RPC");

  const lockReplay = await supaStore.lockOfferAtomic({
    tradeId,
    actorUserId: initId,
    characterSlot: 1,
    expectedRevision: 1,
    idempotencyKey: randomUUID(),
    requestHash: "h1",
    nowMs: Date.now(),
  });
  assert.equal(lockReplay.idempotentReplay, true, "SupabaseTradeStore propagates idempotentReplay on lock");

  const settleReplay = await supaStore.settleTradeAtomic({
    tradeId,
    actorUserId: initId,
    characterSlot: 1,
    expectedRevision: 1,
    idempotencyKey: randomUUID(),
    requestHash: "h2",
    nowMs: Date.now(),
  });
  assert.equal(settleReplay.idempotentReplay, true, "SupabaseTradeStore propagates idempotentReplay on settle");

  const refundReplay = await supaStore.refundEscrowAtomic({
    tradeId,
    actorUserId: initId,
    characterSlot: 1,
    reason: "cancel",
    nextStatus: "cancelled",
    idempotencyKey: randomUUID(),
    requestHash: "h3",
    nowMs: Date.now(),
  });
  assert.equal(refundReplay.idempotentReplay, true, "SupabaseTradeStore propagates idempotentReplay on refund");
}

export async function runPhase3TradeTests(): Promise<string[]> {
  const results: string[] = [];

  assertTradeRules();
  results.push("PASS · Phase 3 Trade Rules (tradability, starter-weapon rule, 40..80 bag merges, 1B gold cap)");

  await testHappyPathAndEscrowLifecycle();
  results.push("PASS · Phase 3 Trade Escrow Happy Path & Idempotency Replay");

  await testMidFlightSettlementRollback();
  results.push("PASS · Phase 3 Mid-Flight DB Failure Atomic Rollback (Zero Dupe, Zero Loss)");

  await testOfferChangeRaceAndAutoUnlock();
  results.push("PASS · Phase 3 Offer-Change Anti-Race (offerRevision Mismatch + Auto-Unlock + Refund)");

  await testPreconditionRejections();
  results.push("PASS · Phase 3 Preconditions (Level>=3, Guest, Blocked, 96px, Combat/Downed/Boss, Bag-Full)");

  await testDisconnectRecoveryTimeoutAndCrashRecovery();
  results.push("PASS · Phase 3 Cancel, 30s Disconnect Grace, Crash Recovery & Audit Logs");

  await testTradeClientWrapper();
  results.push("PASS · Phase 3 TradeClient WS/Push, Revision Alerts, Countdown & SaveSync Hook");

  await testSupabaseTradeStoreReplayAndAtomicCreate();
  results.push("PASS · Phase 3 SupabaseTradeStore Atomic Invite RPC & Idempotent Replay Propagation");

  return results;
}

const isStandaloneEntry =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === "string" &&
  basename(process.argv[1]).includes("phase3TradeTests");

if (isStandaloneEntry) {
  runPhase3TradeTests()
    .then((lines) => {
      for (const line of lines) console.log(line);
    })
    .catch((err) => {
      console.error("Phase 3 Trade tests failed:", err);
      process.exitCode = 1;
    });
}
