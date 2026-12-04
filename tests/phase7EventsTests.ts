import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  EVENT_EXCLUSIVE_ITEMS,
  isEventExclusiveItem,
  isItemTradable,
} from "../src/data/eventItems";
import {
  SAMPLE_FESTIVAL_EVENT,
  validateEventDefinitionJson,
  type GameEventDefinition,
} from "../src/data/eventDefinitions";
import { ITEMS } from "../src/data/items";
import type { SaveDataV2 } from "../src/data/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  EVENT_ACTION_SANITY_CAPS,
  EventService,
  EventServiceError,
  MemoryEventStore,
  SupabaseEventStore,
  deliverEventRewardsWithBagFallback,
  type EventRewardDeliveryRequest,
} from "../server/eventService";
import { EventApiError, EventClient } from "../src/net/eventClient";

function makeFullBagSave(capacity: 40 | 80, includePrismShardStack = false): SaveDataV2 {
  const bag: SaveDataV2["bag"] = [];
  if (includePrismShardStack) {
    bag.push({
      uid: "bag_shard_stack",
      defId: "mat_prism_shard",
      qty: 10,
      enhanceLevel: 0,
    });
  }
  while (bag.length < capacity) {
    bag.push({
      uid: `bag_fill_${bag.length}`,
      defId: "wpn_starter",
      qty: 1,
      enhanceLevel: 0,
    });
  }
  return {
    version: 3,
    savedAt: 1_796_300_000_000,
    mapId: "town",
    classId: "prism_knight",
    player: {
      name: "FestivalTester",
      x: 1200,
      y: 1200,
      hp: 200,
      level: 10,
      xp: 0,
      xpNext: 500,
      gold: 100,
      overdrive: 0,
      respawnWaypointId: "wp_town",
    },
    equipment: {},
    bag,
    bagCapacity: capacity,
    backpackTier: capacity === 80 ? 4 : 0,
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    quests: {},
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0 },
  };
}

export async function runPhase7EventsTests(results: string[] = []): Promise<string[]> {
  // -------------------------------------------------------------------------
  // 1. Event-exclusive items & SAMPLE_FESTIVAL_EVENT validation
  // -------------------------------------------------------------------------
  const exclusiveKeys = Object.keys(EVENT_EXCLUSIVE_ITEMS);
  assert.equal(exclusiveKeys.length, 4, "Exactly 4 event-exclusive items defined");
  for (const key of exclusiveKeys) {
    const item = EVENT_EXCLUSIVE_ITEMS[key];
    assert.equal(item.id, key);
    assert.equal(item.eventOnly, true, `${key} marked eventOnly: true`);
    assert.equal(item.tradable, false, `${key} marked tradable: false`);
    assert.equal(isEventExclusiveItem(key), true);
    assert.equal(isItemTradable(key), false);
  }
  assert.equal(isEventExclusiveItem("pot_hp"), false);
  assert.equal(isItemTradable("pot_hp"), true);

  assert.equal(SAMPLE_FESTIVAL_EVENT.title, "Lễ Hội Sắc Quang Rực Rỡ");
  assert.equal(SAMPLE_FESTIVAL_EVENT.tasks.length, 4);
  assert.equal(SAMPLE_FESTIVAL_EVENT.milestones.length, 4);
  assert.equal(SAMPLE_FESTIVAL_EVENT.shopItems.length, 4);
  assert.ok(
    SAMPLE_FESTIVAL_EVENT.shopItems.some((s) => Boolean(ITEMS[s.itemId])),
    "Sample event shop includes standard ITEMS entry"
  );
  assert.ok(
    SAMPLE_FESTIVAL_EVENT.shopItems.some((s) => Boolean(EVENT_EXCLUSIVE_ITEMS[s.itemId])),
    "Sample event shop includes event-exclusive item"
  );

  const sampleValidation = validateEventDefinitionJson(SAMPLE_FESTIVAL_EVENT);
  assert.equal(sampleValidation.ok, true, "SAMPLE_FESTIVAL_EVENT validates cleanly");

  // Strict schema rejection tests
  const invalidPayloads: unknown[] = [
    "{ malformed json",
    "",
    [],
    null,
    { ...SAMPLE_FESTIVAL_EVENT, id: "BAD ID!" },
    { ...SAMPLE_FESTIVAL_EVENT, bannerColor: "not-a-color" },
    {
      ...SAMPLE_FESTIVAL_EVENT,
      startsAt: "2026-12-10T00:00:00Z",
      endsAt: "2026-12-01T00:00:00Z",
    },
    {
      ...SAMPLE_FESTIVAL_EVENT,
      tasks: [{ ...SAMPLE_FESTIVAL_EVENT.tasks[0], actionKind: "hack_gold" }],
    },
    {
      ...SAMPLE_FESTIVAL_EVENT,
      tasks: [{ ...SAMPLE_FESTIVAL_EVENT.tasks[0], targetCount: 0 }],
    },
    {
      ...SAMPLE_FESTIVAL_EVENT,
      shopItems: [{ ...SAMPLE_FESTIVAL_EVENT.shopItems[0], itemId: "nonexistent_item_999" }],
    },
    {
      ...SAMPLE_FESTIVAL_EVENT,
      milestones: [
        SAMPLE_FESTIVAL_EVENT.milestones[0],
        { ...SAMPLE_FESTIVAL_EVENT.milestones[1], pointsRequired: SAMPLE_FESTIVAL_EVENT.milestones[0].pointsRequired },
      ],
    },
  ];
  for (const bad of invalidPayloads) {
    const res = validateEventDefinitionJson(bad);
    assert.equal(res.ok, false, "Malformed event JSON rejected by validateEventDefinitionJson");
  }
  results.push("PASS · Event Items, Sample Festival Event & Strict Admin JSON Validation");

  // -------------------------------------------------------------------------
  // 2. Server-counted task progress, sanity caps & active window enforcement
  // -------------------------------------------------------------------------
  let clockMs = Date.parse("2026-11-30T23:59:59+07:00"); // 1s before SAMPLE_FESTIVAL_EVENT starts
  const store = new MemoryEventStore([SAMPLE_FESTIVAL_EVENT], clockMs);
  const service = new EventService({
    store,
    nowProvider: () => clockMs,
    getPlayerLevel: async () => 10,
  });

  const userA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const userB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

  // Before window starts: no active events, action does NOT count
  assert.equal((await service.getActiveEventsForPlayer(userA)).length, 0);
  const beforeStartAct = await service.recordRealAction(userA, "kill_enemies", 10, { source: "combat" });
  assert.equal(beforeStartAct.updatedEvents.length, 0, "Actions before startsAt do not count");

  // Move inside active window
  clockMs = Date.parse("2026-12-04T12:00:00+07:00");
  assert.equal((await service.getActiveEventsForPlayer(userA)).length, 1);

  // Untrusted client flag or invalid count rejected
  await assert.rejects(
    () => service.recordRealAction(userA, "kill_enemies", 1, { clientUntrusted: true }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 403
  );
  await assert.rejects(
    () => service.recordRealAction(userA, "kill_enemies", -3),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 400
  );

  // Sanity cap: requesting 500 kills in a single server hook is capped to EVENT_ACTION_SANITY_CAPS.kill_enemies (25)
  const capped = await service.recordRealAction(userA, "kill_enemies", 500, { source: "combat", mapId: "meadow" });
  assert.equal(capped.sanityCapped, true);
  assert.equal(capped.appliedCount, EVENT_ACTION_SANITY_CAPS.kill_enemies);
  assert.equal(capped.updatedEvents[0].actionCounts.kill_enemies, 25);

  // Task still 25/30 -> claiming fails
  await assert.rejects(
    () =>
      service.claimTask({
        userId: userA,
        eventId: SAMPLE_FESTIVAL_EVENT.id,
        taskId: "task_festival_hunt",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 409
  );

  // Finish remaining 5 kills -> 30/30
  await service.recordRealAction(userA, "kill_enemies", 5, { source: "combat" });
  const activeViewAfterKills = await service.getActiveEventsForPlayer(userA);
  const huntTaskView = activeViewAfterKills[0].tasks.find((t) => t.id === "task_festival_hunt")!;
  assert.equal(huntTaskView.currentCount, 30);
  assert.equal(huntTaskView.canClaim, true);

  // After window ends: actions do NOT count and claims are blocked with 410
  clockMs = Date.parse("2027-01-01T00:00:01+07:00");
  assert.equal((await service.getActiveEventsForPlayer(userA)).length, 0);
  const afterEndAct = await service.recordRealAction(userA, "kill_enemies", 5, { source: "combat" });
  assert.equal(afterEndAct.updatedEvents.length, 0, "Actions after endsAt do not count");
  await assert.rejects(
    () =>
      service.claimTask({
        userId: userA,
        eventId: SAMPLE_FESTIVAL_EVENT.id,
        taskId: "task_festival_hunt",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 410
  );

  // Restore active clock
  clockMs = Date.parse("2026-12-04T12:05:00+07:00");
  results.push("PASS · Server-Counted Tasks, Sanity Caps & Window Enforcement");

  // -------------------------------------------------------------------------
  // 3. Task/Milestone claims, duplicate blocking & concurrency idempotency
  // -------------------------------------------------------------------------
  const claimTaskKey = randomUUID();
  const taskClaim1 = await service.claimTask({
    userId: userA,
    eventId: SAMPLE_FESTIVAL_EVENT.id,
    taskId: "task_festival_hunt",
    idempotencyKey: claimTaskKey,
  });
  assert.equal(taskClaim1.grantedPoints, 150);
  assert.equal(taskClaim1.grantedCurrency, 80);
  assert.equal(taskClaim1.grantedGold, 150);
  assert.equal(taskClaim1.progress.points, 150);
  assert.equal(taskClaim1.progress.currencyBalance, 80);

  // Idempotent replay returns identical response without double granting
  const taskClaimReplay = await service.claimTask({
    userId: userA,
    eventId: SAMPLE_FESTIVAL_EVENT.id,
    taskId: "task_festival_hunt",
    idempotencyKey: claimTaskKey,
  });
  assert.equal(taskClaimReplay.progress.currencyBalance, 80);

  // Different key duplicate claim blocked
  await assert.rejects(
    () =>
      service.claimTask({
        userId: userA,
        eventId: SAMPLE_FESTIVAL_EVENT.id,
        taskId: "task_festival_hunt",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 409
  );

  // Concurrent 5-way race on Milestone I (150 pts reached): strictly 1 succeeds, 4 blocked!
  const msRace = await Promise.allSettled(
    Array.from({ length: 5 }, () =>
      service.claimMilestone({
        userId: userA,
        eventId: SAMPLE_FESTIVAL_EVENT.id,
        milestoneId: "ms_festival_150",
        idempotencyKey: randomUUID(),
      })
    )
  );
  const msWins = msRace.filter((r) => r.status === "fulfilled");
  const msFails = msRace.filter((r) => r.status === "rejected");
  assert.equal(msWins.length, 1, "Concurrent duplicate milestone claims yield strictly 1 win");
  assert.equal(msFails.length, 4, "4 duplicate concurrent milestone claims blocked");

  // Unreached milestone II (300 pts) blocked
  await assert.rejects(
    () =>
      service.claimMilestone({
        userId: userA,
        eventId: SAMPLE_FESTIVAL_EVENT.id,
        milestoneId: "ms_festival_300",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 409
  );
  results.push("PASS · Task/Milestone Claims, Idempotency Replay & Duplicate Milestone Race Block");

  // -------------------------------------------------------------------------
  // 4. Limited-stock Shop concurrent race (per-user limit & global last stock)
  // -------------------------------------------------------------------------
  // Create a custom limited-stock event via Admin CRUD JSON
  const limitedEventJson: GameEventDefinition = {
    id: "ev_limited_flash_sale",
    title: "Phiên Chợ Quang Phổ Giới Hạn",
    subtitle: "Kiểm tra đồng bộ kho giới hạn và nhiệm vụ Co-op.",
    bannerColor: "#38b6ff",
    startsAt: "2026-12-01T00:00:00+07:00",
    endsAt: "2026-12-20T23:59:59+07:00",
    enabled: true,
    currencyId: "chroma_petals",
    currencyName: "Cánh Hoa Sắc Quang",
    tasks: [
      {
        id: "task_coop_clear",
        title: "Hoàn Thành Co-op",
        actionKind: "complete_coop",
        targetCount: 2,
        rewardPoints: 100,
        rewardCurrency: 300,
      },
    ],
    milestones: [
      {
        id: "ms_coop_100",
        title: "Mốc Đồng Đội",
        pointsRequired: 100,
        rewards: { currency: 50, items: [{ defId: "pot_hp", qty: 2 }] },
      },
    ],
    shopItems: [
      {
        offerId: "offer_user_limit_2",
        itemId: "ev_festival_elixir",
        qty: 1,
        cost: 40,
        purchaseLimitPerUser: 2,
      },
      {
        offerId: "offer_global_last_2",
        itemId: "ev_prism_lantern",
        qty: 1,
        cost: 50,
        purchaseLimitPerUser: 1,
        globalStockLimit: 2,
      },
      {
        offerId: "offer_level_15_blade",
        itemId: "ev_chroma_banner_blade",
        qty: 1,
        cost: 10,
        purchaseLimitPerUser: 1,
        minLevel: 15,
      },
    ],
  };

  await service.upsertEventFromJson(JSON.stringify(limitedEventJson));

  // Verify complete_coop server hook counts toward task_coop_clear
  await service.recordRealAction(userA, "complete_coop", 2, { source: "coop", roomId: "room-1" });
  await service.claimTask({
    userId: userA,
    eventId: limitedEventJson.id,
    taskId: "task_coop_clear",
    idempotencyKey: randomUUID(),
  });

  // Min level enforcement (getPlayerLevel returns 10 < 15)
  await assert.rejects(
    () =>
      service.buyShopOffer({
        userId: userA,
        eventId: limitedEventJson.id,
        offerId: "offer_level_15_blade",
        playerLevel: 99, // Untrusted client level ignored when getPlayerLevel is set
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 403
  );

  // Per-user limit race: userA fires 6 concurrent buys on purchaseLimitPerUser = 2
  const perUserRace = await Promise.allSettled(
    Array.from({ length: 6 }, () =>
      service.buyShopOffer({
        userId: userA,
        eventId: limitedEventJson.id,
        offerId: "offer_user_limit_2",
        quantity: 1,
        idempotencyKey: randomUUID(),
      })
    )
  );
  assert.equal(perUserRace.filter((r) => r.status === "fulfilled").length, 2, "Strictly 2 succeed for purchaseLimitPerUser=2");
  assert.equal(perUserRace.filter((r) => r.status === "rejected").length, 4, "Strictly 4 rejected");

  // Global last-stock race: 6 distinct users each with 500 petals race onto globalStockLimit = 2
  const racers = [
    userA,
    userB,
    "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
    "ffffffff-ffff-4fff-8fff-ffffffffffff",
  ];
  for (const uid of racers) {
    store.grantTestProgress(limitedEventJson.id, uid, { currencyBalance: 500 });
  }
  const globalRace = await Promise.allSettled(
    racers.map((uid) =>
      service.buyShopOffer({
        userId: uid,
        eventId: limitedEventJson.id,
        offerId: "offer_global_last_2",
        quantity: 1,
        idempotencyKey: randomUUID(),
      })
    )
  );
  const globalWins = globalRace.filter((r) => r.status === "fulfilled");
  const globalLosses = globalRace.filter((r) => r.status === "rejected");
  assert.equal(globalWins.length, 2, "Global stock limit 2 allows strictly 2 winners across 6 concurrent users");
  assert.equal(globalLosses.length, 4, "Remaining 4 concurrent buyers get out-of-stock rejection");

  const flashRecord = await store.getEventRecord(limitedEventJson.id);
  assert.equal(flashRecord?.shopStockCounts.offer_global_last_2, 2);
  results.push("PASS · Event Shop Per-User Limit, Min-Level & Global Stock Concurrent Race");

  // -------------------------------------------------------------------------
  // 5. Full-Bag Mailbox Safety (40/40 & 80/80 bags never lose items!) & Rollback
  // -------------------------------------------------------------------------
  const mailboxInbox: (EventRewardDeliveryRequest & { mailId: string })[] = [];
  const bag40 = makeFullBagSave(40, false);
  const bag40Store = new MemoryEventStore([SAMPLE_FESTIVAL_EVENT], clockMs);
  bag40Store.grantTestProgress(SAMPLE_FESTIVAL_EVENT.id, userA, {
    points: 800,
    currencyBalance: 500,
    actionCounts: { mine_resources: 15 },
  });
  const bag40Service = new EventService({
    store: bag40Store,
    nowProvider: () => clockMs,
    getPlayerLevel: async () => 20,
    deliverRewards: async (req) =>
      deliverEventRewardsWithBagFallback({
        save: bag40,
        req,
        sendToMailbox: async (mailReq) => {
          const mailId = randomUUID();
          mailboxInbox.push({ ...mailReq, mailId });
          return { mailId };
        },
      }),
  });

  // Buying equipment on 40/40 full bag routes equipment safely to Mailbox!
  const fullBagBuy = await bag40Service.buyShopOffer({
    userId: userA,
    eventId: SAMPLE_FESTIVAL_EVENT.id,
    offerId: "offer_chroma_banner_blade",
    idempotencyKey: randomUUID(),
  });
  assert.equal(bag40.bag.length, 40, "40/40 bag slot count untouched");
  assert.equal(fullBagBuy.delivery.deliveredVia, "mailbox");
  assert.equal(fullBagBuy.delivery.mailboxItems.length, 1);
  assert.equal(fullBagBuy.delivery.mailboxItems[0].defId, "ev_chroma_banner_blade");
  assert.equal(mailboxInbox.length, 1);

  // 80/80 full bag WITH existing mat_prism_shard stack: stackable merges in bag, equipment goes to Mailbox!
  const bag80 = makeFullBagSave(80, true);
  const bag80Mailbox: (EventRewardDeliveryRequest & { mailId: string })[] = [];
  const bag80Service = new EventService({
    store: bag40Store,
    nowProvider: () => clockMs,
    deliverRewards: async (req) =>
      deliverEventRewardsWithBagFallback({
        save: bag80,
        req,
        sendToMailbox: async (mailReq) => {
          const mailId = randomUUID();
          bag80Mailbox.push({ ...mailReq, mailId });
          return { mailId };
        },
      }),
  });

  // Claim mine task (rewards 5x mat_prism_shard -> merges into existing stack on 80/80 bag!)
  const mineClaim = await bag80Service.claimTask({
    userId: userA,
    eventId: SAMPLE_FESTIVAL_EVENT.id,
    taskId: "task_festival_mine",
    idempotencyKey: randomUUID(),
  });
  assert.equal(bag80.bag.length, 80);
  assert.equal(bag80.bag[0].qty, 15, "Stackable mat_prism_shard merged 10 -> 15 on 80/80 bag");
  assert.equal(mineClaim.delivery.deliveredVia, "bag");

  // Claim milestone IV (1000 gold + 120 currency + ev_starlight_crest equipment -> gold added, equipment safely mailed!)
  const ms4Claim = await bag80Service.claimMilestone({
    userId: userA,
    eventId: SAMPLE_FESTIVAL_EVENT.id,
    milestoneId: "ms_festival_800",
    idempotencyKey: randomUUID(),
  });
  assert.equal(bag80.player.gold, 1100, "Gold delivered even with 80/80 full bag");
  assert.equal(ms4Claim.delivery.deliveredVia, "hybrid");
  assert.equal(ms4Claim.delivery.mailboxItems[0].defId, "ev_starlight_crest");
  assert.equal(bag80Mailbox.length, 1);

  // Rollback check if deliverRewards throws
  const failingDeliveryService = new EventService({
    store: bag40Store,
    nowProvider: () => clockMs,
    deliverRewards: async () => {
      throw new EventServiceError(503, "Mailbox tạm gián đoạn.", "mailbox_unavailable");
    },
  });
  const beforeFailProgress = await bag40Store.getPlayerProgress(SAMPLE_FESTIVAL_EVENT.id, userA);
  await assert.rejects(
    () =>
      failingDeliveryService.buyShopOffer({
        userId: userA,
        eventId: SAMPLE_FESTIVAL_EVENT.id,
        offerId: "offer_void_prism",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 503
  );
  const afterFailProgress = await bag40Store.getPlayerProgress(SAMPLE_FESTIVAL_EVENT.id, userA);
  assert.equal(afterFailProgress.currencyBalance, beforeFailProgress.currencyBalance, "Currency rolled back if reward delivery fails");

  // Full-bag fallback staging check: if sendToMailbox fails, save.player.gold & bag stacks MUST stay untouched!
  const goldBeforeMailboxFail = bag80.player.gold;
  const shardQtyBeforeMailboxFail = bag80.bag[0].qty;
  const bagLenBeforeMailboxFail = bag80.bag.length;
  await assert.rejects(
    () =>
      deliverEventRewardsWithBagFallback({
        save: bag80,
        req: {
          userId: userA,
          sourceKind: "event_milestone",
          sourceRef: "test-fail-rollback",
          title: "Test Mail Fail",
          body: "Should not partially mutate save",
          gold: 500,
          items: [
            { defId: "mat_prism_shard", qty: 5 },
            { defId: "ev_starlight_crest", qty: 1 },
          ],
        },
        sendToMailbox: async () => {
          throw new EventServiceError(503, "Mailbox down during overflow", "mailbox_down");
        },
      }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 503
  );
  assert.equal(bag80.player.gold, goldBeforeMailboxFail, "save.player.gold untouched when sendToMailbox fails");
  assert.equal(bag80.bag[0].qty, shardQtyBeforeMailboxFail, "bag stack merge untouched when sendToMailbox fails");
  assert.equal(bag80.bag.length, bagLenBeforeMailboxFail, "bag length untouched when sendToMailbox fails");
  results.push("PASS · Full-Bag (40/40 & 80/80) Mailbox Safety & Delivery Failure Rollback");

  // -------------------------------------------------------------------------
  // 6. Admin JSON CRUD, Toggle & Audit Logs
  // -------------------------------------------------------------------------
  await assert.rejects(
    () => service.upsertEventFromJson("{ invalid json"),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 400
  );
  await service.toggleEvent(SAMPLE_FESTIVAL_EVENT.id, false);
  assert.equal(
    (await service.getActiveEventsForPlayer(userA)).some((e) => e.id === SAMPLE_FESTIVAL_EVENT.id),
    false,
    "Toggled-off event disappears from active player list"
  );
  await assert.rejects(
    () =>
      service.buyShopOffer({
        userId: userA,
        eventId: SAMPLE_FESTIVAL_EVENT.id,
        offerId: "offer_festival_elixir",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 409
  );
  const adminAll = await service.listAllEventsAdmin();
  assert.equal(adminAll.length, 2, "Admin sees both disabled and enabled events");
  await service.toggleEvent(SAMPLE_FESTIVAL_EVENT.id, true);
  const auditLogs = await service.getEventLogsAdmin(SAMPLE_FESTIVAL_EVENT.id, 50);
  assert.ok(auditLogs.some((l) => l.logKind === "admin_toggle"));
  assert.ok(auditLogs.some((l) => l.logKind === "action"));
  results.push("PASS · Admin JSON CRUD, Event Toggle & Audit Logs");

  // -------------------------------------------------------------------------
  // 7. EventClient HTTP Typed Client Contract
  // -------------------------------------------------------------------------
  const capturedRequests: { url: string; method: string; auth: string | null; idem: string | null; body: string | null }[] = [];
  let syncCalls = 0;
  const mockFetch: typeof fetch = async (input, init) => {
    const url = input instanceof URL ? input.toString() : String(input);
    const headers = new Headers(init?.headers);
    capturedRequests.push({
      url,
      method: init?.method ?? "GET",
      auth: headers.get("Authorization"),
      idem: headers.get("Idempotency-Key"),
      body: typeof init?.body === "string" ? init.body : null,
    });
    if (url.endsWith("/api/events/active")) {
      return new Response(JSON.stringify({ events: activeViewAfterKills }), { status: 200 });
    }
    if (url.includes("/tasks/") && url.endsWith("/claim")) {
      return new Response(JSON.stringify(taskClaim1), { status: 200 });
    }
    if (url.includes("/milestones/") && url.endsWith("/claim")) {
      return new Response(JSON.stringify(ms4Claim), { status: 200 });
    }
    if (url.includes("/shop/") && url.endsWith("/buy")) {
      return new Response(JSON.stringify(fullBagBuy), { status: 200 });
    }
    if (url.endsWith("/api/internal/events") && (init?.method ?? "GET") === "POST") {
      return new Response(JSON.stringify({ event: SAMPLE_FESTIVAL_EVENT }), { status: 200 });
    }
    if (url.endsWith("/toggle")) {
      return new Response(JSON.stringify({ event: { ...SAMPLE_FESTIVAL_EVENT, enabled: false } }), { status: 200 });
    }
    return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
  };

  const client = new EventClient(
    { accessToken: async () => "player-jwt-token-1234567890" },
    mockFetch,
    "https://api.pixtel.local",
    () => {
      syncCalls += 1;
    }
  );
  const clientEvents = await client.getActiveEvents();
  assert.equal(clientEvents.length, 1);
  await client.claimTask(SAMPLE_FESTIVAL_EVENT.id, "task_festival_hunt", "11111111-1111-4111-8111-111111111111");
  await client.claimMilestone(SAMPLE_FESTIVAL_EVENT.id, "ms_festival_800", "22222222-2222-4222-8222-222222222222");
  await client.buyShopOffer(SAMPLE_FESTIVAL_EVENT.id, "offer_chroma_banner_blade", 1, "33333333-3333-4333-8333-333333333333");
  assert.equal(syncCalls, 3, "onRewardSync invoked for task, milestone, and shop buy");
  assert.equal(capturedRequests[1].idem, "11111111-1111-4111-8111-111111111111");

  const upsertedAdmin = await client.upsertEventAdmin("admin-secret-token-1234567890", SAMPLE_FESTIVAL_EVENT);
  assert.equal(upsertedAdmin.id, SAMPLE_FESTIVAL_EVENT.id);
  const toggledAdmin = await client.toggleEventAdmin("admin-secret-token-1234567890", SAMPLE_FESTIVAL_EVENT.id, false);
  assert.equal(toggledAdmin.enabled, false);

  const unauthClient = new EventClient(null, mockFetch, "https://api.pixtel.local");
  await assert.rejects(
    () => unauthClient.getActiveEvents(),
    (err: unknown) => err instanceof EventApiError && err.status === 401
  );
  results.push("PASS · EventClient Typed Player & Admin Endpoints");

  // -------------------------------------------------------------------------
  // 8. SQL Migration Security & Atomic RPC Invariants
  // -------------------------------------------------------------------------
  const sqlPath = path.resolve(process.cwd(), "supabase/migrations/20261204112000_phase7_events.sql");
  const sql = fs.readFileSync(sqlPath, "utf8");
  for (const needle of [
    "create table public.live_events",
    "create table public.player_event_progress",
    "create table public.event_idempotency_keys",
    "create table public.event_logs",
    "enable row level security",
    "revoke all on public.live_events, public.player_event_progress, public.event_idempotency_keys, public.event_logs",
    "using (enabled = true)",
    "public.record_event_action_atomic",
    "public.claim_event_reward_atomic",
    "public.buy_event_shop_atomic",
    "public.finalize_event_delivery_atomic",
    "public.rollback_event_claim_atomic",
    "public.rollback_event_shop_buy_atomic",
    "public.cleanup_expired_event_idempotency_keys",
    "security definer",
    "set search_path = public, pg_temp",
    "for update",
    "to service_role",
    "'replayed', false",
    "'{\"replayed\": true}'::jsonb",
    "'deliveryRecorded'",
    "event_delivery_already_finalized",
    "rollback_claim",
    "rollback_buy",
  ]) {
    assert.ok(sql.includes(needle), `SQL migration contains invariant: ${needle}`);
  }
  results.push("PASS · Phase 7 Events SQL Migration RLS & Atomic RPC Invariants");

  // -------------------------------------------------------------------------
  // 9. SupabaseEventStore Delivery Rollback, Retry & Accurate Replay Delivery
  // -------------------------------------------------------------------------
  let sbDeliverCount = 0;
  let shouldFailNextDeliver = false;
  let forceRpcError: string | null = null;
  let deliverMode: "hybrid" | "bag" = "hybrid";
  const sbRpcCalls: string[] = [];

  const sbState = {
    currencyBalance: 200,
    claimedMilestoneIds: [] as string[],
    shopPurchaseCounts: {} as Record<string, number>,
    shopStockCounts: {} as Record<string, number>,
    idempotency: new Map<string, Record<string, unknown>>(),
  };

  const mockSupabase = {
    rpc: async (fn: string, args: Record<string, unknown> = {}) => {
      sbRpcCalls.push(fn);
      if (forceRpcError) {
        const msg = forceRpcError;
        forceRpcError = null;
        return { data: null, error: { message: msg } };
      }

      const key = `${String(args.p_user_id)}::${String(args.p_idempotency_key)}`;

      if (fn === "claim_event_reward_atomic") {
        const prior = sbState.idempotency.get(key);
        if (prior) {
          return { data: { ...prior, replayed: true }, error: null };
        }
        sbState.currencyBalance += 120;
        sbState.claimedMilestoneIds.push(String(args.p_target_id));
        const resp: Record<string, unknown> = {
          replayed: false,
          deliveryRecorded: false,
          delivery: null,
          eventId: SAMPLE_FESTIVAL_EVENT.id,
          claimKind: "milestone",
          targetId: args.p_target_id,
          grantedPoints: 0,
          grantedCurrency: 120,
          grantedGold: 1000,
          grantedItems: [{ defId: "ev_starlight_crest", qty: 1 }],
          progress: {
            eventId: SAMPLE_FESTIVAL_EVENT.id,
            userId: userA,
            actionCounts: {},
            points: 800,
            currencyBalance: sbState.currencyBalance,
            claimedTaskIds: [],
            claimedMilestoneIds: [...sbState.claimedMilestoneIds],
            shopPurchaseCounts: { ...sbState.shopPurchaseCounts },
            updatedAt: new Date(clockMs).toISOString(),
          },
        };
        sbState.idempotency.set(key, resp);
        return { data: resp, error: null };
      }

      if (fn === "buy_event_shop_atomic") {
        const prior = sbState.idempotency.get(key);
        if (prior) {
          return { data: { ...prior, replayed: true }, error: null };
        }
        const offerId = String(args.p_offer_id);
        const qty = Number(args.p_quantity ?? 1);
        sbState.currencyBalance -= 120 * qty;
        sbState.shopPurchaseCounts[offerId] = (sbState.shopPurchaseCounts[offerId] ?? 0) + qty;
        sbState.shopStockCounts[offerId] = (sbState.shopStockCounts[offerId] ?? 0) + qty;
        const resp: Record<string, unknown> = {
          replayed: false,
          deliveryRecorded: false,
          delivery: null,
          eventId: SAMPLE_FESTIVAL_EVENT.id,
          offerId,
          itemId: "ev_prism_lantern",
          quantityBought: qty,
          grantedQty: qty,
          costPaid: 120 * qty,
          globalStockIncremented: true,
          shopStockCounts: { ...sbState.shopStockCounts },
          progress: {
            eventId: SAMPLE_FESTIVAL_EVENT.id,
            userId: userA,
            actionCounts: {},
            points: 800,
            currencyBalance: sbState.currencyBalance,
            claimedTaskIds: [],
            claimedMilestoneIds: [...sbState.claimedMilestoneIds],
            shopPurchaseCounts: { ...sbState.shopPurchaseCounts },
            updatedAt: new Date(clockMs).toISOString(),
          },
        };
        sbState.idempotency.set(key, resp);
        return { data: resp, error: null };
      }

      if (fn === "finalize_event_delivery_atomic") {
        const prior = sbState.idempotency.get(key);
        if (!prior) return { data: null, error: { message: "idempotency_key_not_found" } };
        const updated = { ...prior, delivery: args.p_delivery, deliveryRecorded: true };
        sbState.idempotency.set(key, updated);
        return { data: updated, error: null };
      }

      if (fn === "rollback_event_claim_atomic") {
        const prior = sbState.idempotency.get(key);
        if (!prior) return { data: { rolledBack: false }, error: null };
        sbState.currencyBalance -= Number(prior.grantedCurrency ?? 0);
        sbState.claimedMilestoneIds = sbState.claimedMilestoneIds.filter((id) => id !== args.p_target_id);
        sbState.idempotency.delete(key);
        return { data: { rolledBack: true }, error: null };
      }

      if (fn === "rollback_event_shop_buy_atomic") {
        const prior = sbState.idempotency.get(key);
        if (!prior) return { data: { rolledBack: false }, error: null };
        const offerId = String(args.p_offer_id);
        const qty = Number(prior.quantityBought ?? 1);
        sbState.currencyBalance += Number(prior.costPaid ?? 0);
        sbState.shopPurchaseCounts[offerId] = Math.max(0, (sbState.shopPurchaseCounts[offerId] ?? 0) - qty);
        sbState.shopStockCounts[offerId] = Math.max(0, (sbState.shopStockCounts[offerId] ?? 0) - qty);
        sbState.idempotency.delete(key);
        return { data: { rolledBack: true }, error: null };
      }

      return { data: null, error: { message: "unexpected rpc" } };
    },
  } as unknown as SupabaseClient;

  const sbStore = new SupabaseEventStore(mockSupabase);
  const sbService = new EventService({
    store: sbStore,
    nowProvider: () => clockMs,
    getPlayerLevel: async () => 20,
    deliverRewards: async (req) => {
      if (shouldFailNextDeliver) {
        shouldFailNextDeliver = false;
        throw new EventServiceError(503, "Mailbox tạm lỗi kết nối.", "mailbox_error");
      }
      sbDeliverCount += 1;
      if (deliverMode === "hybrid") {
        return {
          deliveredVia: "hybrid",
          mailId: `mail-hybrid-${sbDeliverCount}`,
          bagAddedItems: [],
          mailboxItems: req.items,
          goldDelivered: req.gold,
        };
      }
      return {
        deliveredVia: "bag",
        bagAddedItems: req.items,
        mailboxItems: [],
        goldDelivered: req.gold,
      };
    },
  });

  // 9a. Claim fails on deliver -> rollback runs -> retry with SAME key succeeds!
  const idemClaim = randomUUID();
  shouldFailNextDeliver = true;
  await assert.rejects(
    () =>
      sbService.claimMilestone({
        userId: userA,
        eventId: SAMPLE_FESTIVAL_EVENT.id,
        milestoneId: "ms_festival_800",
        idempotencyKey: idemClaim,
      }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 503
  );
  assert.ok(sbRpcCalls.includes("rollback_event_claim_atomic"), "Rollback RPC invoked when Supabase claim deliver fails");
  assert.equal(sbState.currencyBalance, 200, "Currency reverted after claim delivery failure");
  assert.equal(sbState.claimedMilestoneIds.length, 0, "Claimed milestone reverted after delivery failure");
  assert.equal(sbState.idempotency.has(`${userA}::${idemClaim}`), false, "Idempotency row cleared after rollback");

  deliverMode = "hybrid";
  const sbClaimOk = await sbService.claimMilestone({
    userId: userA,
    eventId: SAMPLE_FESTIVAL_EVENT.id,
    milestoneId: "ms_festival_800",
    idempotencyKey: idemClaim,
  });
  assert.equal(sbDeliverCount, 1, "Retry with same Idempotency-Key executes delivery after rollback");
  assert.equal(sbClaimOk.delivery.deliveredVia, "hybrid");
  assert.equal(sbClaimOk.delivery.mailId, "mail-hybrid-1");
  assert.ok(sbRpcCalls.includes("finalize_event_delivery_atomic"), "Delivery persisted via finalize RPC");

  const sbClaimReplay = await sbService.claimMilestone({
    userId: userA,
    eventId: SAMPLE_FESTIVAL_EVENT.id,
    milestoneId: "ms_festival_800",
    idempotencyKey: idemClaim,
  });
  assert.equal(sbDeliverCount, 1, "Replayed Supabase claim skips duplicate deliverRewards");
  assert.equal(sbClaimReplay.delivery.deliveredVia, "hybrid", "Replay returns real persisted delivery mode");
  assert.equal(sbClaimReplay.delivery.mailId, "mail-hybrid-1", "Replay preserves real mailId");

  // 9b. Shop buy fails on deliver -> rollback reverts currency/quota/stock -> retry succeeds!
  const idemBuy = randomUUID();
  shouldFailNextDeliver = true;
  await assert.rejects(
    () =>
      sbService.buyShopOffer({
        userId: userA,
        eventId: SAMPLE_FESTIVAL_EVENT.id,
        offerId: "offer_prism_lantern",
        idempotencyKey: idemBuy,
      }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 503
  );
  assert.ok(sbRpcCalls.includes("rollback_event_shop_buy_atomic"), "Shop rollback RPC invoked when deliver fails");
  assert.equal(sbState.currencyBalance, 320, "Currency reverted cleanly after shop delivery failure");
  assert.equal(sbState.shopPurchaseCounts.offer_prism_lantern, 0, "User shop quota reverted");
  assert.equal(sbState.shopStockCounts.offer_prism_lantern, 0, "Global shop stock reverted");

  deliverMode = "bag";
  const sbBuyOk = await sbService.buyShopOffer({
    userId: userA,
    eventId: SAMPLE_FESTIVAL_EVENT.id,
    offerId: "offer_prism_lantern",
    idempotencyKey: idemBuy,
  });
  assert.equal(sbDeliverCount, 2, "Retry with same Idempotency-Key completes shop delivery");
  assert.equal(sbBuyOk.delivery.deliveredVia, "bag");

  const sbBuyReplay = await sbService.buyShopOffer({
    userId: userA,
    eventId: SAMPLE_FESTIVAL_EVENT.id,
    offerId: "offer_prism_lantern",
    idempotencyKey: idemBuy,
  });
  assert.equal(sbDeliverCount, 2, "Replayed Supabase shop buy skips duplicate deliverRewards");
  assert.equal(sbBuyReplay.delivery.deliveredVia, "bag", "Replay returns real persisted bag delivery, not fabricated mailbox");
  assert.equal(sbBuyReplay.delivery.bagAddedItems[0]?.defId, "ev_prism_lantern");

  forceRpcError = "offer_out_of_stock";
  await assert.rejects(
    () =>
      sbService.buyShopOffer({
        userId: userA,
        eventId: SAMPLE_FESTIVAL_EVENT.id,
        offerId: "offer_prism_lantern",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 409 && err.code === "offer_out_of_stock"
  );
  forceRpcError = "offer_min_level";
  await assert.rejects(
    () =>
      sbService.buyShopOffer({
        userId: userA,
        eventId: SAMPLE_FESTIVAL_EVENT.id,
        offerId: "offer_prism_lantern",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof EventServiceError && err.statusCode === 403 && err.code === "offer_min_level"
  );
  results.push("PASS · SupabaseEventStore Delivery Rollback, Retry & Accurate Replay Delivery");

  return results;
}

const isDirectEntry =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.includes("phase7EventsTests"));

if (isDirectEntry) {
  runPhase7EventsTests()
    .then((lines) => {
      for (const line of lines) {
        console.log(line);
      }
      console.log(`\nAll ${lines.length} Phase 7 Events checks passed.`);
    })
    .catch((err) => {
      console.error("Phase 7 Events tests failed:", err);
      process.exitCode = 1;
    });
}
