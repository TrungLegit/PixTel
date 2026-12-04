import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ITEMS } from "../src/data/items";
import type { ItemInstance, SaveDataV3 } from "../src/data/types";
import { MailboxApiError, MailboxClient } from "../src/net/mailboxClient";
import {
  MailboxError,
  MailboxService,
  MemoryMailboxStore,
  SupabaseMailboxStore,
} from "../server/mailboxService";
import type { SupabaseClient } from "@supabase/supabase-js";

function createTestSave(overrides: Partial<SaveDataV3> = {}): SaveDataV3 {
  const base: SaveDataV3 = {
    version: 3,
    savedAt: 1_700_000_000_000,
    mapId: "town",
    classId: "prism_knight",
    player: {
      name: "MailboxTester",
      x: 1280,
      y: 1312,
      hp: 120,
      level: 10,
      xp: 0,
      xpNext: 500,
      gold: 100,
      overdrive: 0,
      statPoints: 0,
      allocatedStats: { str: 0, vit: 0, agi: 0, crt: 0 },
      respawnWaypointId: "wp_town",
    },
    equipment: {},
    bag: [],
    bagCapacity: 40,
    backpackTier: 0,
    stash: [],
    autoSell: { maxRarity: "off", includeOffClass: false },
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    discoveredMapIds: ["town"],
    discoveredLore: [],
    unlockedHiddenItems: [],
    unlockedHiddenRecipes: [],
    defeatedBossIds: [],
    seenCutscenes: [],
    tutorialCompleted: true,
    progression: {
      completedTrials: [],
      chronicleEntries: [],
      selectedTitle: "wanderer",
      selectedAura: "none",
    },
    quests: {},
    stats: {
      kills: 0,
      mined: 0,
      chestsOpened: 0,
      bossesDefeated: 0,
      reactionsTriggered: 0,
    },
  };
  return { ...base, ...overrides };
}

function makeFillerEquipmentBag(count: number, extraSlots: ItemInstance[] = []): ItemInstance[] {
  const bag: ItemInstance[] = extraSlots.map((item) => ({ ...item }));
  for (let i = bag.length; i < count; i += 1) {
    bag.push({
      uid: `filler_${i}`,
      defId: "wpn_meadow_edge",
      qty: 1,
      enhanceLevel: 0,
      pityBonus: 0,
    });
  }
  return bag;
}

export async function runPhase7MailboxTests(): Promise<string[]> {
  const results: string[] = [];
  let nowMs = Date.UTC(2026, 11, 4, 5, 0, 0);

  // Verify test fixture item IDs exist in ITEMS
  for (const id of [
    "pot_hp",
    "mat_iron_ore",
    "mat_prism_shard",
    "wpn_meadow_edge",
    "wpn_amber_fury",
    "arm_quartz_plate",
  ]) {
    assert.ok(ITEMS[id], `Test fixture item '${id}' must exist in ITEMS`);
  }

  // 1. Send / Validation / Deduplication / List / Read
  {
    const store = new MemoryMailboxStore();
    const service = new MailboxService(store, { nowProvider: () => nowMs });
    const userA = "user-alpha";
    const userB = "user-beta";

    await assert.rejects(
      () =>
        service.sendMail({
          userId: userA,
          sourceKind: "system",
          title: "Invalid item",
          attachments: { items: [{ defId: "nonexistent_item_xyz", qty: 1 }] },
        }),
      (err: unknown) => err instanceof MailboxError && err.statusCode === 400
    );

    await assert.rejects(
      () =>
        service.sendMail({
          userId: userA,
          sourceKind: "system",
          title: "Negative gold",
          attachments: { gold: -5 },
        }),
      (err: unknown) => err instanceof MailboxError && err.statusCode === 400
    );

    await assert.rejects(
      () =>
        service.sendMail({
          userId: userA,
          sourceKind: "system",
          title: "Already expired",
          expiresAt: new Date(nowMs - 1_000).toISOString(),
        }),
      (err: unknown) => err instanceof MailboxError && err.statusCode === 400
    );

    const sent1 = await service.sendMail({
      userId: userA,
      sourceKind: "giftcode",
      sourceRef: "WELCOME2026",
      title: "Quà Tân Thủ",
      body: "Chào mừng đến với PixTel!",
      attachments: {
        gold: 500,
        items: [
          { defId: "pot_hp", qty: 5 },
          { defId: "mat_prism_shard", qty: 12 },
          {
            defId: "wpn_meadow_edge",
            qty: 1,
            enhanceLevel: 3,
            infusedElement: "wind",
            bonusStats: { atk: 4 },
          },
        ],
      },
    });
    assert.equal(sent1.deduplicated, false);

    // SourceRef deduplication (including concurrent Promise.all)
    const dedupBatch = await Promise.all(
      Array.from({ length: 4 }, () =>
        service.sendMail({
          userId: userA,
          sourceKind: "giftcode",
          sourceRef: "WELCOME2026",
          title: "Quà Tân Thủ",
          attachments: { gold: 500 },
        })
      )
    );
    for (const res of dedupBatch) {
      assert.equal(res.deduplicated, true);
      assert.equal(res.mail.id, sent1.mail.id);
    }

    const list1 = await service.listMail(userA);
    assert.equal(list1.mails.length, 1);
    assert.equal(list1.unreadCount, 1);
    assert.equal(list1.claimableCount, 1);

    // Other user cannot read or list userA's mail
    const listB = await service.listMail(userB);
    assert.equal(listB.mails.length, 0);
    await assert.rejects(
      () => service.markRead(userB, sent1.mail.id),
      (err: unknown) => err instanceof MailboxError && err.statusCode === 404
    );

    // Mark read is idempotent and updates unreadCount
    const read1 = await service.markRead(userA, sent1.mail.id);
    assert.equal(read1.isRead, true);
    assert.ok(read1.readAt);
    const read2 = await service.markRead(userA, sent1.mail.id, nowMs + 5_000);
    assert.equal(read2.readAt, read1.readAt);

    const list2 = await service.listMail(userA);
    assert.equal(list2.unreadCount, 0);
    assert.equal(list2.mails.length, 1, "Unclaimed unexpired mail must never be deleted");

    results.push("PASS · Phase 7.2 Mailbox send validation, sourceRef deduplication, list & markRead");
  }

  // 2. Full claim into empty bag + duplicate claim block
  {
    const store = new MemoryMailboxStore();
    const service = new MailboxService(store, { nowProvider: () => nowMs });
    const userId = "user-empty-bag";
    await store.setSave(userId, createTestSave({ player: { ...createTestSave().player, gold: 100 } }), 1);

    const { mail } = await service.sendMail({
      userId,
      sourceKind: "event",
      title: "Quà Sự Kiện",
      attachments: {
        gold: 500,
        items: [
          { defId: "pot_hp", qty: 5 },
          { defId: "mat_prism_shard", qty: 12 },
          {
            defId: "wpn_meadow_edge",
            qty: 1,
            enhanceLevel: 3,
            infusedElement: "wind",
            bonusStats: { atk: 4 },
          },
        ],
      },
    });

    const claimRes = await service.claimMail(userId, mail.id, randomUUID());
    assert.equal(claimRes.claimedGold, 500);
    assert.equal(claimRes.claimedItems.length, 3);
    assert.equal(claimRes.remainingItems.length, 0);
    assert.equal(claimRes.partialClaim, false);
    assert.equal(claimRes.fullyClaimed, true);
    assert.equal(claimRes.transferred, true);
    assert.equal(claimRes.version, 2);
    assert.equal(claimRes.save.player.gold, 600);
    assert.equal(claimRes.save.bag.length, 3);

    const claimedSword = claimRes.save.bag.find((i) => i.defId === "wpn_meadow_edge");
    assert.ok(claimedSword);
    assert.equal(claimedSword.enhanceLevel, 3);
    assert.equal(claimedSword.infusedElement, "wind");
    assert.equal(claimedSword.bonusStats?.atk, 4);

    // Subsequent claim with different idempotency key rejects cleanly
    await assert.rejects(
      () => service.claimMail(userId, mail.id, randomUUID()),
      (err: unknown) => err instanceof MailboxError && err.statusCode === 409 && err.code === "MAIL_ALREADY_CLAIMED"
    );

    results.push("PASS · Phase 7.2 Full claim into empty bag preserves item stats & rejects double claim");
  }

  // 3. Full bag (40/40) retention, stacking into existing slot, zero-transfer version stability, and freeing 1 slot
  {
    const store = new MemoryMailboxStore();
    const service = new MailboxService(store, { nowProvider: () => nowMs });
    const userId = "user-full-40";
    const fullBag40 = makeFillerEquipmentBag(40, [
      { uid: "existing_pot", defId: "pot_hp", qty: 10, enhanceLevel: 0, pityBonus: 0 },
    ]);
    await store.setSave(
      userId,
      createTestSave({
        bagCapacity: 40,
        backpackTier: 0,
        bag: fullBag40,
      }),
      1
    );

    const { mail } = await service.sendMail({
      userId,
      sourceKind: "compensation",
      title: "Bồi Thường Bảo Trì",
      attachments: {
        gold: 250,
        items: [
          { defId: "pot_hp", qty: 5 }, // Should merge into existing stack (10 -> 15) without needing a new slot
          { defId: "mat_iron_ore", qty: 4 }, // Needs 1 new slot -> must stay in mail!
          { defId: "wpn_amber_fury", qty: 1, enhanceLevel: 2 }, // Equipment -> needs 1 new slot -> must stay in mail!
        ],
      },
    });

    const res1 = await service.claimMail(userId, mail.id, randomUUID());
    assert.equal(res1.claimedGold, 250);
    assert.deepEqual(res1.claimedItems, [{ defId: "pot_hp", qty: 5 }]);
    assert.equal(res1.remainingItems.length, 2);
    assert.equal(res1.remainingItems[0].defId, "mat_iron_ore");
    assert.equal(res1.remainingItems[1].defId, "wpn_amber_fury");
    assert.equal(res1.partialClaim, true);
    assert.equal(res1.fullyClaimed, false);
    assert.equal(res1.transferred, true);
    assert.equal(res1.version, 2);
    assert.equal(res1.save.player.gold, 350);
    assert.equal(res1.save.bag.length, 40);
    assert.equal(res1.save.bag.find((i) => i.uid === "existing_pot")?.qty, 15);

    // Retry while bag is STILL 40/40 (new idempotency key): nothing transferred, save version MUST NOT bump!
    const resNoSpace = await service.claimMail(userId, mail.id, randomUUID());
    assert.equal(resNoSpace.claimedGold, 0);
    assert.equal(resNoSpace.claimedItems.length, 0);
    assert.equal(resNoSpace.remainingItems.length, 2);
    assert.equal(resNoSpace.partialClaim, true);
    assert.equal(resNoSpace.fullyClaimed, false);
    assert.equal(resNoSpace.transferred, false);
    assert.equal(resNoSpace.version, 2, "Version must NOT bump when nothing could be transferred");

    // Free 1 bag slot (40 -> 39): mat_iron_ore fits, wpn_amber_fury still stays safe in mailbox
    const currentAfter2 = await store.getSave(userId);
    assert.ok(currentAfter2);
    const trimmed1: SaveDataV3 = {
      ...currentAfter2.save,
      version: 3,
      bag: currentAfter2.save.bag.slice(0, 39),
    };
    await store.setSave(userId, trimmed1, currentAfter2.version);
    const versionBeforeFree1 = (await store.getSave(userId))!.version;

    const res3 = await service.claimMail(userId, mail.id, randomUUID());
    assert.equal(res3.claimedGold, 0);
    assert.deepEqual(res3.claimedItems, [{ defId: "mat_iron_ore", qty: 4 }]);
    assert.deepEqual(res3.remainingItems, [{ defId: "wpn_amber_fury", qty: 1, enhanceLevel: 2 }]);
    assert.equal(res3.partialClaim, true);
    assert.equal(res3.fullyClaimed, false);
    assert.equal(res3.transferred, true);
    assert.equal(res3.version, versionBeforeFree1 + 1);
    assert.equal(res3.save.bag.length, 40);

    // Free 1 more slot (40 -> 39): wpn_amber_fury can finally be claimed!
    const currentAfter3 = await store.getSave(userId);
    assert.ok(currentAfter3);
    const trimmed2: SaveDataV3 = {
      ...currentAfter3.save,
      version: 3,
      bag: currentAfter3.save.bag.slice(0, 39),
    };
    await store.setSave(userId, trimmed2, currentAfter3.version);
    const versionBeforeFree2 = (await store.getSave(userId))!.version;

    const res4 = await service.claimMail(userId, mail.id, randomUUID());
    assert.equal(res4.claimedItems.length, 1);
    assert.equal(res4.claimedItems[0].defId, "wpn_amber_fury");
    assert.equal(res4.remainingItems.length, 0);
    assert.equal(res4.partialClaim, false);
    assert.equal(res4.fullyClaimed, true);
    assert.equal(res4.transferred, true);
    assert.equal(res4.version, versionBeforeFree2 + 1);
    assert.ok(res4.save.bag.some((i) => i.defId === "wpn_amber_fury" && i.enhanceLevel === 2));

    results.push("PASS · Phase 7.2 Full bag 40/40 retention, stack merge, non-bump on 0-transfer, & incremental claim");
  }

  // 4. Expanded bag 80/80 retention & 9999 stack cap safety
  {
    const store = new MemoryMailboxStore();
    const service = new MailboxService(store, { nowProvider: () => nowMs });
    const userId = "user-full-80";
    const fullBag80 = makeFillerEquipmentBag(80, [
      { uid: "shards_near_cap", defId: "mat_prism_shard", qty: 9995, enhanceLevel: 0, pityBonus: 0 },
    ]);
    await store.setSave(
      userId,
      createTestSave({
        backpackTier: 4,
        bagCapacity: 80,
        bag: fullBag80,
      }),
      5
    );

    const { mail } = await service.sendMail({
      userId,
      sourceKind: "event",
      title: "Kho Thưởng Lớn",
      attachments: {
        gold: 100,
        items: [
          { defId: "mat_prism_shard", qty: 10 }, // 9995 + 10 > 9999 and 0 free slots -> stays safely in mail!
          { defId: "mat_prism_shard", qty: 4 }, // 9995 + 4 = 9999 -> fits existing stack!
          { defId: "arm_quartz_plate", qty: 1 }, // Equipment -> stays safely in mail!
        ],
      },
    });

    const res1 = await service.claimMail(userId, mail.id, randomUUID());
    assert.equal(res1.claimedGold, 100);
    assert.deepEqual(res1.claimedItems, [{ defId: "mat_prism_shard", qty: 4 }]);
    assert.equal(res1.remainingItems.length, 2);
    assert.equal(res1.partialClaim, true);
    assert.equal(res1.fullyClaimed, false);
    assert.equal(res1.version, 6);
    assert.equal(res1.save.bag.length, 80);
    assert.equal(res1.save.bag.find((i) => i.uid === "shards_near_cap")?.qty, 9999);

    // Free 2 slots in 80-slot bag -> claim remaining 10 shards + armor cleanly
    const current = await store.getSave(userId);
    assert.ok(current);
    await store.setSave(userId, { ...current.save, bag: current.save.bag.slice(0, 78) }, current.version);
    const verBefore = (await store.getSave(userId))!.version;

    const res2 = await service.claimMail(userId, mail.id, randomUUID());
    assert.equal(res2.claimedItems.length, 2);
    assert.equal(res2.remainingItems.length, 0);
    assert.equal(res2.fullyClaimed, true);
    assert.equal(res2.version, verBefore + 1);
    assert.equal(res2.save.bag.length, 80);

    results.push("PASS · Phase 7.2 Full expanded bag 80/80 retention & 9999 stack limit safety");
  }

  // 5. Concurrent Promise.all claim idempotency & race prevention
  {
    const store = new MemoryMailboxStore();
    const service = new MailboxService(store, { nowProvider: () => nowMs });
    const userId = "user-concurrency";
    await store.setSave(userId, createTestSave({ player: { ...createTestSave().player, gold: 0 } }), 1);

    // Case A: Same idempotencyKey raced 10x in parallel
    const mailA = (
      await service.sendMail({
        userId,
        sourceKind: "attendance",
        title: "Điểm Danh Ngày 7",
        attachments: {
          gold: 1000,
          items: [{ defId: "wpn_meadow_edge", qty: 1 }],
        },
      })
    ).mail;

    const sharedKey = randomUUID();
    const sameKeyResults = await Promise.all(
      Array.from({ length: 10 }, () => service.claimMail(userId, mailA.id, sharedKey))
    );
    for (const r of sameKeyResults) {
      assert.equal(r.claimedGold, 1000);
      assert.equal(r.claimedItems.length, 1);
      assert.equal(r.version, 2);
    }
    const saveAfterA = (await store.getSave(userId))!;
    assert.equal(saveAfterA.save.player.gold, 1000, "Gold must only be granted once under same-key race");
    assert.equal(saveAfterA.save.bag.length, 1, "Equipment must only be granted once under same-key race");

    // Case B: 6 DIFFERENT idempotencyKeys raced in parallel on the same mail
    const mailB = (
      await service.sendMail({
        userId,
        sourceKind: "event",
        title: "Thưởng Đua Top",
        attachments: {
          gold: 750,
          items: [{ defId: "arm_quartz_plate", qty: 1 }],
        },
      })
    ).mail;

    const raceOutcomes = await Promise.allSettled(
      Array.from({ length: 6 }, () => service.claimMail(userId, mailB.id, randomUUID()))
    );
    const fulfilled = raceOutcomes.filter((o) => o.status === "fulfilled");
    const rejected = raceOutcomes.filter((o) => o.status === "rejected");
    assert.equal(fulfilled.length, 1, "Strictly 1 concurrent distinct-key claim may succeed");
    assert.equal(rejected.length, 5, "Other 5 concurrent distinct-key claims must reject");
    for (const fail of rejected) {
      assert.ok(
        fail.status === "rejected" &&
          fail.reason instanceof MailboxError &&
          fail.reason.code === "MAIL_ALREADY_CLAIMED"
      );
    }
    const saveAfterB = (await store.getSave(userId))!;
    assert.equal(saveAfterB.save.player.gold, 1750, "Gold must not double-grant under distinct-key race");
    assert.equal(saveAfterB.save.bag.length, 2, "Item must not double-grant under distinct-key race");

    results.push("PASS · Phase 7.2 Concurrent Promise.all idempotency & anti-double-grant race safety");
  }

  // 6. Expired mail rejection & claimAllEligible mixed inbox
  {
    const store = new MemoryMailboxStore();
    const service = new MailboxService(store, { nowProvider: () => nowMs });
    const userId = "user-expiry-and-all";
    // Start with 39/40 slots so only 1 equipment item fits across claimAllEligible
    await store.setSave(
      userId,
      createTestSave({ bagCapacity: 40, bag: makeFillerEquipmentBag(39) }),
      1
    );

    const expiringMail = (
      await service.sendMail({
        userId,
        sourceKind: "system",
        title: "Thư Sắp Hết Hạn",
        attachments: { gold: 999, items: [{ defId: "pot_hp", qty: 2 }] },
        expiresAt: new Date(nowMs + 60_000).toISOString(),
      })
    ).mail;

    const activeMail1 = (
      await service.sendMail(
        {
          userId,
          sourceKind: "attendance",
          title: "Thư Hợp Lệ 1",
          attachments: { gold: 100, items: [{ defId: "wpn_meadow_edge", qty: 1 }] },
          expiresAt: new Date(nowMs + 3_600_000).toISOString(),
        },
        nowMs + 100
      )
    ).mail;

    const activeMail2 = (
      await service.sendMail(
        {
          userId,
          sourceKind: "event",
          title: "Thư Hợp Lệ 2",
          attachments: { gold: 200, items: [{ defId: "wpn_amber_fury", qty: 1 }] },
          expiresAt: new Date(nowMs + 3_600_000).toISOString(),
        },
        nowMs + 200
      )
    ).mail;

    // Advance time past expiringMail's deadline
    const expiredNow = nowMs + 60_001;
    const listedDefault = await service.listMail(userId, expiredNow);
    assert.equal(listedDefault.mails.length, 2);
    assert.ok(!listedDefault.mails.some((m) => m.id === expiringMail.id));

    const listedAll = await service.listMail(userId, expiredNow, { includeExpired: true });
    assert.equal(listedAll.mails.length, 3);
    assert.equal(listedAll.mails.find((m) => m.id === expiringMail.id)?.isExpired, true);

    await assert.rejects(
      () => service.claimMail(userId, expiringMail.id, randomUUID(), expiredNow),
      (err: unknown) => err instanceof MailboxError && err.statusCode === 410 && err.code === "MAIL_EXPIRED"
    );
    await assert.rejects(
      () => service.markRead(userId, expiringMail.id, expiredNow),
      (err: unknown) => err instanceof MailboxError && err.statusCode === 410 && err.code === "MAIL_EXPIRED"
    );

    // claimAllEligible claims activeMail1 fully (fills 40/40) and activeMail2's gold while keeping wpn_amber_fury safe
    const batchPrefix = randomUUID();
    const batchResults = await Promise.all([
      service.claimAllEligible(userId, batchPrefix, expiredNow),
      service.claimAllEligible(userId, batchPrefix, expiredNow),
    ]);
    for (const batch of batchResults) {
      assert.equal(batch.totalClaimedGold, 300);
      assert.equal(batch.totalClaimedItems.length, 1);
      assert.equal(batch.totalClaimedItems[0].defId, "wpn_meadow_edge");
      assert.equal(batch.fullyClaimedMailCount, 1);
      assert.equal(batch.partialMailCount, 1);
      assert.equal(batch.remainingItemsCount, 1);
      assert.equal(batch.save.bag.length, 40);
      assert.equal(batch.save.player.gold, 400);
    }

    const postList = await service.listMail(userId, expiredNow);
    const mail2View = postList.mails.find((m) => m.id === activeMail2.id);
    assert.ok(mail2View);
    assert.equal(mail2View.partialClaim, true);
    assert.deepEqual(mail2View.remainingItems, [{ defId: "wpn_amber_fury", qty: 1 }]);
    assert.ok(postList.mails.some((m) => m.id === activeMail1.id), "Claimed mail view remains inspectable");

    results.push("PASS · Phase 7.2 Expired mail 410 rejection & concurrent claimAllEligible partial-bag safety");
  }

  // 7. MailboxClient HTTP contract & onSaveSync behavior
  {
    const requests: Array<{ url: string; method: string; auth: string | null; idemKey: string | null }> = [];
    let syncCount = 0;
    let lastSyncedVersion = 0;
    const sampleSave = createTestSave({ player: { ...createTestSave().player, gold: 999 } });

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const headers = new Headers(init?.headers);
      requests.push({
        url,
        method: init?.method ?? "GET",
        auth: headers.get("Authorization"),
        idemKey: headers.get("Idempotency-Key"),
      });

      if (url.endsWith("/api/mail") && (init?.method ?? "GET") === "GET") {
        return new Response(
          JSON.stringify({
            mails: [],
            unreadCount: 0,
            claimableCount: 0,
            serverNow: new Date(nowMs).toISOString(),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/api/mail/mail-1/read")) {
        return new Response(
          JSON.stringify({
            id: "mail-1",
            userId: "u1",
            sourceKind: "system",
            sourceRef: null,
            title: "Test",
            body: "",
            attachments: { gold: 0, items: [] },
            claimedAttachmentIndices: [],
            goldClaimed: false,
            readAt: new Date(nowMs).toISOString(),
            claimedAt: null,
            expiresAt: null,
            createdAt: new Date(nowMs).toISOString(),
            isRead: true,
            isExpired: false,
            remainingGold: 0,
            remainingItems: [],
            partialClaim: false,
            fullyClaimed: true,
            hasUnclaimedRewards: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/api/mail/mail-1/claim")) {
        return new Response(
          JSON.stringify({
            claimedGold: 0,
            claimedItems: [],
            remainingItems: [{ defId: "wpn_amber_fury", qty: 1 }],
            partialClaim: false,
            fullyClaimed: false,
            transferred: false,
            mail: {
              id: "mail-1",
              userId: "u1",
              sourceKind: "system",
              sourceRef: null,
              title: "Test",
              body: "",
              attachments: { gold: 0, items: [{ defId: "wpn_amber_fury", qty: 1 }] },
              claimedAttachmentIndices: [],
              goldClaimed: false,
              readAt: null,
              claimedAt: null,
              expiresAt: null,
              createdAt: new Date(nowMs).toISOString(),
              isRead: false,
              isExpired: false,
              remainingGold: 0,
              remainingItems: [{ defId: "wpn_amber_fury", qty: 1 }],
              partialClaim: false,
              fullyClaimed: false,
              hasUnclaimedRewards: true,
            },
            save: sampleSave,
            version: 7,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.endsWith("/api/mail/claim-all")) {
        return new Response(
          JSON.stringify({
            results: [],
            claimedMailCount: 1,
            partialMailCount: 0,
            fullyClaimedMailCount: 1,
            totalClaimedGold: 500,
            totalClaimedItems: [],
            remainingItemsCount: 0,
            save: sampleSave,
            version: 8,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
    };

    const client = new MailboxClient(
      { accessToken: async () => "jwt-token-test" },
      {
        fetchImpl: mockFetch,
        apiBase: "https://api.example.test",
        onSaveSync: (_save, version) => {
          syncCount += 1;
          lastSyncedVersion = version;
        },
      }
    );

    await client.listMail();
    await client.markRead("mail-1");

    // transferred: false must NOT fire onSaveSync
    const noTransferRes = await client.claimMail("mail-1");
    assert.equal(noTransferRes.transferred, false);
    assert.equal(syncCount, 0);

    // claimAll with transferred gold fires onSaveSync
    const allRes = await client.claimAll();
    assert.equal(allRes.totalClaimedGold, 500);
    assert.equal(syncCount, 1);
    assert.equal(lastSyncedVersion, 8);

    assert.equal(requests.length, 4);
    assert.equal(requests[2].auth, "Bearer jwt-token-test");
    assert.ok(requests[2].idemKey && /^[0-9a-f-]{36}$/i.test(requests[2].idemKey));
    assert.ok(requests[3].idemKey && /^[0-9a-f-]{36}$/i.test(requests[3].idemKey));

    const guestClient = new MailboxClient(null, { fetchImpl: mockFetch });
    await assert.rejects(
      () => guestClient.listMail(),
      (err: unknown) => err instanceof MailboxApiError && err.status === 401
    );

    results.push("PASS · Phase 7.2 MailboxClient HTTP routes, UUID Idempotency-Key & conditional onSaveSync");
  }

  // 8. SQL Migration Invariants
  {
    const thisDir = fileURLToPath(new URL(".", import.meta.url));
    const relativeCandidate = resolve(thisDir, "../supabase/migrations/20261204110000_phase7_mailbox.sql");
    const sqlPath = existsSync(relativeCandidate)
      ? relativeCandidate
      : resolve("supabase/migrations/20261204110000_phase7_mailbox.sql");
    const sql = readFileSync(sqlPath, "utf8");

    const requiredSnippets = [
      "create table public.player_mailbox",
      "create table public.mailbox_idempotency_keys",
      "claimed_attachment_indices int[]",
      "gold_claimed boolean",
      "primary key (user_id, idempotency_key)",
      "enable row level security",
      "revoke all on public.player_mailbox, public.mailbox_idempotency_keys",
      "from public, anon, authenticated",
      'create policy "players can select own player_mailbox"',
      "using (auth.uid() = user_id)",
      "create or replace function public.send_player_mail",
      "create or replace function public.claim_player_mail_atomic",
      "create or replace function public.claim_all_player_mail_atomic",
      "create or replace function public.mark_player_mail_read",
      "security definer",
      "set search_path = public, pg_temp",
      "for update",
      "from public.player_saves",
      "version = v_save_row.version + 1",
      "to service_role",
    ];

    for (const snippet of requiredSnippets) {
      assert.ok(
        sql.toLowerCase().includes(snippet.toLowerCase()),
        `SQL migration must include '${snippet}'`
      );
    }

    results.push("PASS · Phase 7.2 SQL migration RLS, FOR UPDATE atomic RPCs & privilege invariants");
  }

  // 9. SupabaseMailboxStore RPC contract, snake_case mapping & PostgreSQL error code translation
  {
    const rpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];
    const uid = randomUUID();
    const mid = randomUUID();
    const sampleSave = createTestSave({ player: { ...createTestSave().player, gold: 350 } });
    let nextError: string | null = null;

    const mockSupabase = {
      rpc: async (fn: string, params: Record<string, unknown> = {}) => {
        rpcCalls.push({ fn, params });
        if (nextError) {
          const msg = nextError;
          nextError = null;
          return { data: null, error: { message: msg } };
        }
        if (fn === "send_player_mail") {
          return {
            data: {
              deduplicated: false,
              mail: {
                id: mid,
                userId: uid,
                sourceKind: params.p_source_kind,
                sourceRef: params.p_source_ref,
                title: params.p_title,
                body: params.p_body,
                attachments: params.p_attachments,
                claimedAttachmentIndices: [],
                goldClaimed: false,
                readAt: null,
                claimedAt: null,
                expiresAt: params.p_expires_at,
                createdAt: new Date(nowMs).toISOString(),
              },
            },
            error: null,
          };
        }
        if (fn === "claim_player_mail_atomic") {
          return {
            data: {
              claimedGold: 250,
              claimedItems: [{ defId: "pot_hp", qty: 2 }],
              remainingItems: [{ defId: "wpn_amber_fury", qty: 1 }],
              partialClaim: true,
              fullyClaimed: false,
              transferred: true,
              mail: {
                id: mid,
                userId: uid,
                sourceKind: "event",
                sourceRef: null,
                title: "Mock Mail",
                body: "",
                attachments: {
                  gold: 250,
                  items: [
                    { defId: "pot_hp", qty: 2 },
                    { defId: "wpn_amber_fury", qty: 1 },
                  ],
                },
                claimedAttachmentIndices: [0],
                goldClaimed: true,
                readAt: new Date(nowMs).toISOString(),
                claimedAt: null,
                expiresAt: null,
                createdAt: new Date(nowMs).toISOString(),
              },
              save: sampleSave,
              version: 4,
            },
            error: null,
          };
        }
        return { data: 0, error: null };
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            order: async () => ({
              data: [
                {
                  id: mid,
                  user_id: uid,
                  source_kind: "giftcode",
                  source_ref: "CODE1",
                  title: "Từ DB",
                  body: "Nội dung",
                  attachments: { gold: 100, items: [{ defId: "pot_hp", qty: 1 }] },
                  claimed_attachment_indices: [],
                  gold_claimed: false,
                  read_at: null,
                  claimed_at: null,
                  expires_at: null,
                  created_at: new Date(nowMs).toISOString(),
                },
              ],
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const sbStore = new SupabaseMailboxStore(mockSupabase);
    const sbService = new MailboxService(sbStore, { nowProvider: () => nowMs });

    const sent = await sbService.sendMail({
      userId: uid,
      sourceKind: "event",
      title: "Mock Event",
      attachments: { gold: 250, items: [{ defId: "pot_hp", qty: 2 }, { defId: "wpn_amber_fury", qty: 1 }] },
    });
    assert.equal(sent.mail.id, mid);

    const listed = await sbService.listMail(uid);
    assert.equal(listed.mails.length, 1);
    assert.equal(listed.mails[0].sourceRef, "CODE1");

    const claimed = await sbService.claimMail(uid, mid, randomUUID());
    assert.equal(claimed.partialClaim, true);
    assert.equal(claimed.claimedGold, 250);
    assert.equal(claimed.version, 4);
    const claimRpc = rpcCalls.find((c) => c.fn === "claim_player_mail_atomic");
    assert.ok(claimRpc);
    assert.ok(Array.isArray(claimRpc.params.p_stackable_def_ids));
    assert.ok((claimRpc.params.p_stackable_def_ids as string[]).includes("pot_hp"));
    assert.ok(!(claimRpc.params.p_stackable_def_ids as string[]).includes("wpn_amber_fury"));

    nextError = "mail_expired";
    await assert.rejects(
      () => sbService.claimMail(uid, mid, randomUUID()),
      (err: unknown) => err instanceof MailboxError && err.statusCode === 410 && err.code === "MAIL_EXPIRED"
    );

    nextError = "save_too_large";
    await assert.rejects(
      () => sbService.claimMail(uid, mid, randomUUID()),
      (err: unknown) => err instanceof MailboxError && err.statusCode === 413 && err.code === "MAIL_SAVE_TOO_LARGE"
    );

    results.push("PASS · Phase 7.2 SupabaseMailboxStore RPC contract, stackable metadata & error mapping");
  }

  return results;
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.includes("phase7MailboxTests"));
if (isDirectExecution) {
  runPhase7MailboxTests()
    .then((lines) => {
      for (const line of lines) console.log(line);
      console.log(`All ${lines.length} Phase 7 Mailbox test suites passed.`);
    })
    .catch((err) => {
      console.error("Phase 7 Mailbox tests FAILED:", err);
      process.exitCode = 1;
    });
}
