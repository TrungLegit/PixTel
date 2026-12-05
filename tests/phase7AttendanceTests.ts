import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ATTENDANCE_7_DAY_REWARDS,
  ATTENDANCE_CATCHUP_COST_GOLD,
  ATTENDANCE_TOTAL_DAYS,
  UTC7_OFFSET_MS,
  VALID_ATTENDANCE_CLASSES,
  diffUtcPlus7Days,
  getUtcPlus7DateKey,
  resolveAttendanceDayReward,
} from "../src/data/attendanceRewards";
import { ITEMS, canClassEquip } from "../src/data/items";
import type { ClassId, ItemInstance, SaveDataV2 } from "../src/data/types";
import { AttendanceApiError, AttendanceClient } from "../src/net/attendanceClient";
import {
  AttendanceError,
  AttendanceService,
  MemoryAttendanceStore,
  SupabaseAttendanceStore,
  type AttendanceMailDeliveryRequest,
  type ClaimAttendanceInput,
} from "../server/attendanceService";

function makeTestSave(classId: ClassId, gold: number, fillBagToCapacity = false): SaveDataV2 {
  const bag: ItemInstance[] = [];
  if (fillBagToCapacity) {
    for (let i = 0; i < 40; i++) {
      bag.push({
        uid: `full_bag_item_${i}`,
        defId: "wpn_starter",
        qty: 1,
        enhanceLevel: 0,
      });
    }
  }
  return {
    version: 3,
    savedAt: 1_700_000_000_000,
    mapId: "town",
    classId,
    player: {
      name: "AttendanceHero",
      x: 1280,
      y: 1312,
      hp: 100,
      level: 5,
      xp: 0,
      xpNext: 100,
      gold,
      overdrive: 0,
      respawnWaypointId: "wp_town",
    },
    equipment: {},
    bag,
    bagCapacity: 40,
    backpackTier: 0,
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    quests: {},
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0 },
  };
}

interface MailboxEntry {
  mailId: string;
  req: AttendanceMailDeliveryRequest;
}

function createMemoryMailboxDeliverer(mailbox: MailboxEntry[]) {
  return async (req: AttendanceMailDeliveryRequest) => {
    const mailId = randomUUID();
    mailbox.push({ mailId, req });
    return { mailId, deliveredViaMailbox: true };
  };
}

export async function runPhase7AttendanceTests(results: string[]): Promise<void> {
  // 1. UTC+7 Midnight Rollover (23:59 UTC+7 vs 00:01 UTC+7, i.e., 16:59Z vs 17:01Z)
  assert.equal(UTC7_OFFSET_MS, 7 * 60 * 60 * 1000, "UTC+7 offset must be exactly 7 hours");

  const t2359Utc7 = Date.parse("2026-12-04T16:59:00Z"); // 2026-12-04 23:59:00 UTC+7
  const t0000Utc7 = Date.parse("2026-12-04T17:00:00Z"); // 2026-12-05 00:00:00 UTC+7
  const t0001Utc7 = Date.parse("2026-12-04T17:01:00Z"); // 2026-12-05 00:01:00 UTC+7
  assert.equal(getUtcPlus7DateKey(t2359Utc7), "2026-12-04");
  assert.equal(getUtcPlus7DateKey(t0000Utc7), "2026-12-05");
  assert.equal(getUtcPlus7DateKey(t0001Utc7), "2026-12-05");
  assert.equal(diffUtcPlus7Days("2026-12-04", t2359Utc7), 0);
  assert.equal(diffUtcPlus7Days("2026-12-04", t0001Utc7), 1);
  assert.equal(diffUtcPlus7Days(t2359Utc7, t0001Utc7), 1);
  assert.equal(diffUtcPlus7Days("2026-12-04T16:59:00Z", t0001Utc7), 1);
  assert.equal(getUtcPlus7DateKey(Date.parse("2026-12-31T16:59:59Z")), "2026-12-31");
  assert.equal(getUtcPlus7DateKey(Date.parse("2026-12-31T17:01:00Z")), "2027-01-01");

  let serverNowMs = t2359Utc7;
  const rolloverStore = new MemoryAttendanceStore();
  const rolloverMails: MailboxEntry[] = [];
  const rolloverService = new AttendanceService({
    store: rolloverStore,
    nowProvider: () => serverNowMs,
    mailDeliveryCallback: createMemoryMailboxDeliverer(rolloverMails),
  });

  const beforeMidnight = await rolloverService.getAttendanceStatus("user-rollover", "prism_knight");
  assert.equal(beforeMidnight.startDateUtc7, "2026-12-04");
  assert.equal(beforeMidnight.serverDateUtc7, "2026-12-04");
  assert.equal(beforeMidnight.unlockedDayIndex, 1);
  assert.equal(beforeMidnight.days[0].status, "available");
  assert.equal(beforeMidnight.days[1].status, "locked_future");

  await rolloverService.claimDay({
    userId: "user-rollover",
    classId: "prism_knight",
    dayIndex: 1,
    kind: "daily",
    idempotencyKey: randomUUID(),
  });

  // Advance 2 minutes across UTC+7 midnight (16:59Z -> 17:01Z)
  serverNowMs = t0001Utc7;
  const afterMidnight = await rolloverService.getAttendanceStatus("user-rollover", "prism_knight");
  assert.equal(afterMidnight.serverDateUtc7, "2026-12-05");
  assert.equal(afterMidnight.unlockedDayIndex, 2);
  assert.equal(afterMidnight.days[0].status, "claimed");
  assert.equal(afterMidnight.days[1].status, "available");
  assert.equal(afterMidnight.days[2].status, "locked_future");
  results.push("PASS · Phase 7 Attendance UTC+7 midnight rollover (16:59Z -> 17:01Z)");

  // 2. Client Clock-Tampering Ignored (Future/Past forged timestamps cannot unlock Day 7 or re-claim Day 1)
  let tamperNowMs = Date.parse("2026-12-04T08:00:00Z"); // 15:00 UTC+7 on Day 1
  const tamperMails: MailboxEntry[] = [];
  const tamperService = new AttendanceService({
    store: new MemoryAttendanceStore(),
    nowProvider: () => tamperNowMs,
    mailDeliveryCallback: createMemoryMailboxDeliverer(tamperMails),
  });
  await tamperService.getAttendanceStatus("user-tamper", "chroma_mage");

  const forgedFuturePayload = {
    userId: "user-tamper",
    classId: "chroma_mage",
    dayIndex: 7,
    kind: "daily",
    idempotencyKey: randomUUID(),
    // Spoofed client clock fields that MUST be ignored
    clientTimestamp: Date.parse("2099-12-31T00:00:00Z"),
    nowMs: Date.parse("2099-12-31T00:00:00Z"),
    clientDateUtc7: "2099-12-31",
    serverDateUtc7: "2099-12-31",
  } as unknown as ClaimAttendanceInput;

  await assert.rejects(
    () => tamperService.claimDay(forgedFuturePayload),
    (err: unknown) => err instanceof AttendanceError && err.statusCode === 403 && err.code === "DAY_LOCKED_FUTURE"
  );
  assert.equal(tamperMails.length, 0, "Forged future clock must never deliver rewards");

  // Claim Day 1 legitimately, then advance to Day 2 and try spoofed past clock to re-claim Day 1
  await tamperService.claimDay({
    userId: "user-tamper",
    classId: "chroma_mage",
    dayIndex: 1,
    kind: "daily",
    idempotencyKey: randomUUID(),
  });
  tamperNowMs += 24 * 60 * 60 * 1000;
  const forgedPastPayload = {
    userId: "user-tamper",
    classId: "chroma_mage",
    dayIndex: 1,
    kind: "daily",
    idempotencyKey: randomUUID(),
    clientTimestamp: Date.parse("2026-12-04T08:00:00Z"),
    clientDateUtc7: "2026-12-04",
  } as unknown as ClaimAttendanceInput;

  await assert.rejects(
    () => tamperService.claimDay(forgedPastPayload),
    (err: unknown) => err instanceof AttendanceError && err.statusCode === 409
  );
  assert.equal(tamperMails.length, 1, "Spoofed past clock must not allow re-claiming Day 1");

  // Also verify SupabaseAttendanceStore never passes client timestamps to RPCs
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const fakeSupabase = {
    async rpc(fn: string, args: Record<string, unknown>) {
      rpcCalls.push({ fn, args });
      if (fn === "get_or_init_attendance_status") {
        return {
          data: {
            cycleId: "beginner_7d",
            startDateUtc7: "2026-12-04",
            serverDateUtc7: "2026-12-04",
            unlockedDayIndex: 1,
            claims: [],
          },
          error: null,
        };
      }
      return {
        data: {
          cycleId: "beginner_7d",
          startDateUtc7: "2026-12-04",
          serverDateUtc7: "2026-12-04",
          unlockedDayIndex: 1,
          deliveredToMailbox: true,
          mailId: randomUUID(),
          claim: {
            id: randomUUID(),
            dayIndex: 1,
            claimKind: "daily",
            claimedDateUtc7: "2026-12-04",
            goldSpent: 0,
            rewards: { gold: 100, items: [] },
            mailId: null,
            createdAt: new Date().toISOString(),
          },
        },
        error: null,
      };
    },
  } as unknown as SupabaseClient;

  const supaStore = new SupabaseAttendanceStore(fakeSupabase);
  const supaService = new AttendanceService({
    store: supaStore,
    nowProvider: () => Date.parse("2026-12-04T08:00:00Z"),
  });
  await supaService.claimDay({
    userId: "user-supa",
    classId: "bit_rogue",
    dayIndex: 1,
    kind: "daily",
    idempotencyKey: randomUUID(),
  });
  const claimRpc = rpcCalls.find((c) => c.fn === "claim_attendance_day_atomic");
  assert.ok(claimRpc, "SupabaseAttendanceStore invokes claim_attendance_day_atomic");
  assert.equal("p_client_time" in claimRpc.args, false);
  assert.equal("p_today_utc7" in claimRpc.args, false);
  results.push("PASS · Phase 7 Attendance client clock-tampering ignored");

  // 3. Class-Aware Day 3 & Day 7 Rewards Matching All 4 Classes
  assert.equal(ATTENDANCE_7_DAY_REWARDS.length, ATTENDANCE_TOTAL_DAYS);
  for (let i = 1; i < ATTENDANCE_7_DAY_REWARDS.length; i++) {
    assert.ok(
      ATTENDANCE_7_DAY_REWARDS[i].gold > ATTENDANCE_7_DAY_REWARDS[i - 1].gold,
      `Day ${i + 1} gold should escalate strictly`
    );
  }

  const day3Weapons = new Set<string>();
  const day7Weapons = new Set<string>();
  for (const classId of VALID_ATTENDANCE_CLASSES) {
    for (let day = 1; day <= ATTENDANCE_TOTAL_DAYS; day++) {
      const resolved = resolveAttendanceDayReward(day, classId);
      assert.ok(resolved.items.length > 0, `Day ${day} must include item rewards`);
      for (const item of resolved.items) {
        const def = ITEMS[item.defId];
        assert.ok(def, `Item ${item.defId} on Day ${day} must exist in ITEMS`);
        if (def.category === "equipment") {
          assert.equal(
            canClassEquip(def, classId),
            true,
            `Equipment ${item.defId} on Day ${day} must be equippable by ${classId}`
          );
          if (def.slot === "weapon") {
            for (const other of VALID_ATTENDANCE_CLASSES) {
              if (other !== classId) {
                assert.equal(
                  canClassEquip(def, other),
                  false,
                  `Class weapon ${item.defId} for ${classId} must NOT fit ${other}`
                );
              }
            }
          }
        }
      }
    }

    const d3 = resolveAttendanceDayReward(3, classId);
    const d3Weapon = d3.items.find((it) => ITEMS[it.defId]?.slot === "weapon");
    assert.ok(d3Weapon, `Day 3 must include a class weapon for ${classId}`);
    day3Weapons.add(d3Weapon.defId);

    const d7 = resolveAttendanceDayReward(7, classId);
    const d7Weapon = d7.items.find((it) => ITEMS[it.defId]?.slot === "weapon");
    const d7Armor = d7.items.find((it) => ITEMS[it.defId]?.slot === "armor");
    const d7Shards = d7.items.find((it) => it.defId === "mat_prism_shard");
    const d7Hp = d7.items.find((it) => ITEMS[it.defId]?.consumableSpec?.group === "hp");
    const d7Stam = d7.items.find((it) => ITEMS[it.defId]?.consumableSpec?.group === "stamina");
    assert.ok(d7Weapon && (ITEMS[d7Weapon.defId].rarity === "rare" || ITEMS[d7Weapon.defId].rarity === "epic"));
    assert.ok(d7Armor && (ITEMS[d7Armor.defId].rarity === "rare" || ITEMS[d7Armor.defId].rarity === "epic"));
    assert.ok(d7Shards && d7Shards.qty >= 30);
    assert.ok(d7Hp && d7Stam);
    day7Weapons.add(d7Weapon.defId);

    // Deliver Day 7 via AttendanceService for each class and inspect delivered mail items
    let classNowMs = Date.parse("2026-12-01T05:00:00Z");
    const classStore = new MemoryAttendanceStore();
    const classMails: MailboxEntry[] = [];
    const classService = new AttendanceService({
      store: classStore,
      nowProvider: () => classNowMs,
      mailDeliveryCallback: createMemoryMailboxDeliverer(classMails),
    });
    await classService.getAttendanceStatus(`user-${classId}`, classId);
    classNowMs += 6 * 24 * 60 * 60 * 1000; // Day 7
    await classService.claimDay({
      userId: `user-${classId}`,
      classId,
      dayIndex: 7,
      kind: "daily",
      idempotencyKey: randomUUID(),
    });
    assert.equal(classMails.length, 1);
    assert.equal(classMails[0].req.rewards.items[0].defId, d7Weapon.defId);
  }
  assert.equal(day3Weapons.size, 5, "All 5 classes receive distinct Day 3 weapons");
  assert.equal(day7Weapons.size, 5, "All 5 classes receive distinct Day 7 weapons");
  results.push("PASS · Phase 7 Attendance class-aware Day 3 & Day 7 rewards across all 5 classes");

  // 4. Catch-Up Rules, Gold Deduction, Rollback & Full-Bag Safe Mailbox Delivery
  let catchupNowMs = Date.parse("2026-12-04T06:00:00Z"); // 13:00 UTC+7 Day 1
  const catchupStore = new MemoryAttendanceStore();
  const catchupMails: MailboxEntry[] = [];
  let shouldFailMailDelivery = false;
  const catchupService = new AttendanceService({
    store: catchupStore,
    nowProvider: () => catchupNowMs,
    mailDeliveryCallback: async (req) => {
      if (shouldFailMailDelivery) {
        throw new AttendanceError(503, "Hòm thư đang bận.", "MAILBOX_UNAVAILABLE");
      }
      const mailId = randomUUID();
      catchupMails.push({ mailId, req });
      return { mailId, deliveredViaMailbox: true };
    },
  });

  // Player starts with 40 gold (< 50 catchup cost) and FULL 40/40 bag
  catchupStore.seedSave("user-catchup", makeTestSave("pixel_tinker", 40, true), 1);
  await catchupService.claimDay({
    userId: "user-catchup",
    classId: "pixel_tinker",
    dayIndex: 1,
    kind: "daily",
    idempotencyKey: randomUUID(),
  });

  // Advance to Day 4 (missed Days 2 & 3)
  catchupNowMs += 3 * 24 * 60 * 60 * 1000;
  const day4Status = await catchupService.getAttendanceStatus("user-catchup", "pixel_tinker");
  assert.equal(day4Status.unlockedDayIndex, 4);
  assert.equal(day4Status.days[0].status, "claimed");
  assert.equal(day4Status.days[1].status, "catchup_available");
  assert.equal(day4Status.days[1].catchupCostGold, ATTENDANCE_CATCHUP_COST_GOLD);
  assert.equal(day4Status.days[2].status, "catchup_available");
  assert.equal(day4Status.days[3].status, "available");
  assert.equal(day4Status.days[3].catchupCostGold, 0);
  assert.equal(day4Status.days[4].status, "locked_future");

  // Wrong kind rejections
  await assert.rejects(
    () =>
      catchupService.claimDay({
        userId: "user-catchup",
        classId: "pixel_tinker",
        dayIndex: 2,
        kind: "daily",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof AttendanceError && err.code === "REQUIRES_CATCHUP"
  );
  await assert.rejects(
    () =>
      catchupService.claimDay({
        userId: "user-catchup",
        classId: "pixel_tinker",
        dayIndex: 4,
        kind: "catchup",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof AttendanceError && err.code === "CATCHUP_ONLY_PAST_DAYS"
  );
  await assert.rejects(
    () =>
      catchupService.claimDay({
        userId: "user-catchup",
        classId: "pixel_tinker",
        dayIndex: 5,
        kind: "catchup",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof AttendanceError && err.code === "DAY_LOCKED_FUTURE"
  );

  // Insufficient gold for catch-up (40 < 50)
  await assert.rejects(
    () =>
      catchupService.claimDay({
        userId: "user-catchup",
        classId: "pixel_tinker",
        dayIndex: 2,
        kind: "catchup",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof AttendanceError && err.code === "INSUFFICIENT_GOLD"
  );
  assert.equal(catchupStore.getLocalSave("user-catchup")?.save.player.gold, 40);

  // Top up to 120 gold while keeping bag at 40/40 full capacity
  catchupStore.seedSave("user-catchup", makeTestSave("pixel_tinker", 120, true), 2);
  const fullBagCatchup = await catchupService.claimDay({
    userId: "user-catchup",
    classId: "pixel_tinker",
    dayIndex: 2,
    kind: "catchup",
    idempotencyKey: randomUUID(),
  });
  assert.equal(fullBagCatchup.save?.player.gold, 70, "Catch-up deducts exactly 50 gold");
  assert.equal(fullBagCatchup.version, 3, "Catch-up save write increments version");
  assert.equal(fullBagCatchup.save?.bag.length, 40, "Full 40/40 bag untouched; items queued safely in Mailbox");
  assert.equal(catchupMails.length, 2, "Day 2 reward delivered to persistent Mailbox safely");
  assert.equal(catchupMails[1].req.rewards.items[0].defId, "mat_prism_shard");

  // Simulate transient mailbox failure -> gold rolls back cleanly, Day 3 remains catchup_available
  shouldFailMailDelivery = true;
  await assert.rejects(
    () =>
      catchupService.claimDay({
        userId: "user-catchup",
        classId: "pixel_tinker",
        dayIndex: 3,
        kind: "catchup",
        idempotencyKey: randomUUID(),
      }),
    (err: unknown) => err instanceof AttendanceError && err.code === "MAILBOX_UNAVAILABLE"
  );
  assert.equal(
    catchupStore.getLocalSave("user-catchup")?.save.player.gold,
    70,
    "Gold rolled back when mailbox delivery fails"
  );
  shouldFailMailDelivery = false;

  const day3Catchup = await catchupService.claimDay({
    userId: "user-catchup",
    classId: "pixel_tinker",
    dayIndex: 3,
    kind: "catchup",
    idempotencyKey: randomUUID(),
  });
  assert.equal(day3Catchup.save?.player.gold, 20);
  assert.equal(
    day3Catchup.claim.rewards.items[0].defId,
    "wpn_volt_blaster",
    "Day 3 catch-up still grants pixel_tinker weapon into Mailbox"
  );
  results.push("PASS · Phase 7 Attendance catch-up rules, gold deduction, rollback & full-bag mailbox safety");

  // 5. Concurrent Promise.all Anti-Duplicate & Idempotency
  const raceStore = new MemoryAttendanceStore();
  raceStore.seedSave("user-race", makeTestSave("bit_rogue", 100), 1);
  const raceMails: MailboxEntry[] = [];
  let raceNowMs = Date.parse("2026-12-04T06:00:00Z");
  const raceService = new AttendanceService({
    store: raceStore,
    nowProvider: () => raceNowMs,
    mailDeliveryCallback: async (req) => {
      await new Promise((r) => setTimeout(r, 5));
      const mailId = randomUUID();
      raceMails.push({ mailId, req });
      return { mailId, deliveredViaMailbox: true };
    },
  });

  // 10 parallel requests with distinct idempotency keys for Day 1 -> strictly 1 succeeds, 9 fail 409
  const raceOutcomes = await Promise.allSettled(
    Array.from({ length: 10 }, () =>
      raceService.claimDay({
        userId: "user-race",
        classId: "bit_rogue",
        dayIndex: 1,
        kind: "daily",
        idempotencyKey: randomUUID(),
      })
    )
  );
  const fulfilled = raceOutcomes.filter((o) => o.status === "fulfilled");
  const rejected = raceOutcomes.filter((o) => o.status === "rejected");
  assert.equal(fulfilled.length, 1, "Strictly 1 concurrent claim succeeds");
  assert.equal(rejected.length, 9, "All 9 duplicate concurrent claims fail");
  for (const r of rejected) {
    assert.ok(r.reason instanceof AttendanceError && r.reason.code === "ALREADY_CLAIMED");
  }
  assert.equal(raceMails.length, 1, "Mailbox receives strictly 1 reward mail");

  // Advance to Day 2 and send 5 concurrent catch-up requests with the SAME idempotencyKey
  raceNowMs += 24 * 60 * 60 * 1000;
  // Wait: Day 1 was claimed, now unlockedDayIndex=2. Advance to Day 3 so Day 2 becomes catch-up!
  raceNowMs += 24 * 60 * 60 * 1000;
  const sharedKey = randomUUID();
  const idemResults = await Promise.all(
    Array.from({ length: 5 }, () =>
      raceService.claimDay({
        userId: "user-race",
        classId: "bit_rogue",
        dayIndex: 2,
        kind: "catchup",
        idempotencyKey: sharedKey,
      })
    )
  );
  assert.equal(idemResults.filter((r) => !r.idempotentReplay).length, 1);
  assert.equal(idemResults.filter((r) => r.idempotentReplay).length, 4);
  assert.equal(raceStore.getLocalSave("user-race")?.save.player.gold, 50, "Gold deducted strictly once");
  assert.equal(raceMails.length, 2, "Idempotent concurrent replays do not duplicate mail");

  // Reusing same key for a different day -> 409 conflict
  await assert.rejects(
    () =>
      raceService.claimDay({
        userId: "user-race",
        classId: "bit_rogue",
        dayIndex: 3,
        kind: "daily",
        idempotencyKey: sharedKey,
      }),
    (err: unknown) => err instanceof AttendanceError && err.code === "IDEMPOTENCY_CONFLICT"
  );

  // SupabaseAttendanceStore idempotency replay with deliverInSql: false does not re-trigger mailDeliveryCallback
  let supaReplayRpcCount = 0;
  let supaCallbackCount = 0;
  const supaReplayFake = {
    async rpc(fn: string) {
      if (fn === "get_or_init_attendance_status") {
        return {
          data: {
            cycleId: "beginner_7d",
            startDateUtc7: "2026-12-04",
            serverDateUtc7: "2026-12-04",
            unlockedDayIndex: 1,
            claims: [],
          },
          error: null,
        };
      }
      supaReplayRpcCount += 1;
      const isReplay = supaReplayRpcCount > 1;
      return {
        data: {
          cycleId: "beginner_7d",
          startDateUtc7: "2026-12-04",
          serverDateUtc7: "2026-12-04",
          unlockedDayIndex: 1,
          deliveredToMailbox: false,
          idempotentReplay: isReplay,
          mailId: "00000000-0000-4000-8000-000000000099",
          claim: {
            id: "00000000-0000-4000-8000-000000000001",
            dayIndex: 1,
            claimKind: "daily",
            claimedDateUtc7: "2026-12-04",
            goldSpent: 0,
            rewards: { gold: 100, items: [] },
            mailId: null,
            createdAt: new Date().toISOString(),
          },
        },
        error: null,
      };
    },
  } as unknown as SupabaseClient;
  const supaReplayService = new AttendanceService({
    store: new SupabaseAttendanceStore(supaReplayFake, { deliverInSql: false }),
    nowProvider: () => Date.parse("2026-12-04T08:00:00Z"),
    mailDeliveryCallback: async () => {
      supaCallbackCount += 1;
      return { mailId: "00000000-0000-4000-8000-000000000099", deliveredViaMailbox: true };
    },
  });
  const supaReplayKey = randomUUID();
  const firstSupaClaim = await supaReplayService.claimDay({
    userId: "user-supa-replay",
    classId: "prism_knight",
    dayIndex: 1,
    kind: "daily",
    idempotencyKey: supaReplayKey,
  });
  const secondSupaClaim = await supaReplayService.claimDay({
    userId: "user-supa-replay",
    classId: "prism_knight",
    dayIndex: 1,
    kind: "daily",
    idempotencyKey: supaReplayKey,
  });
  assert.equal(firstSupaClaim.idempotentReplay, false);
  assert.equal(secondSupaClaim.idempotentReplay, true);
  assert.equal(supaCallbackCount, 1, "Supabase idempotency replay must not invoke mailDeliveryCallback twice");
  results.push("PASS · Phase 7 Attendance Promise.all anti-duplicate & idempotency replay");

  // 6. AttendanceClient REST Transport & onSaveSync Verification
  const fetchCalls: Array<{ url: string; method: string; idempotencyKey: string | null; body: string | null }> = [];
  let syncedSaveVersion = 0;
  let syncedGold = -1;
  const clientService = new AttendanceService({
    store: catchupStore,
    nowProvider: () => catchupNowMs,
    mailDeliveryCallback: createMemoryMailboxDeliverer(catchupMails),
  });
  const client = new AttendanceClient({
    account: { accessToken: async () => "test-jwt-token" },
    apiBase: "https://api.example.test",
    onSaveSync: (sync) => {
      syncedSaveVersion = sync.version;
      syncedGold = sync.save.player.gold;
    },
    fetchImpl: async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const headers = new Headers(init?.headers);
      fetchCalls.push({
        url,
        method: init?.method ?? "GET",
        idempotencyKey: headers.get("Idempotency-Key"),
        body: typeof init?.body === "string" ? init.body : null,
      });
      if (url.includes("/api/attendance/claim")) {
        const parsed = JSON.parse(String(init?.body ?? "{}")) as {
          dayIndex: number;
          kind: "daily" | "catchup";
          classId: ClassId;
        };
        assert.equal("clientTimestamp" in parsed, false);
        assert.equal("nowMs" in parsed, false);
        try {
          const outcome = await clientService.claimDay({
            userId: "user-catchup",
            classId: parsed.classId,
            dayIndex: parsed.dayIndex,
            kind: parsed.kind,
            idempotencyKey: headers.get("Idempotency-Key") ?? "",
          });
          return new Response(JSON.stringify(outcome), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        } catch (err) {
          if (err instanceof AttendanceError) {
            return new Response(JSON.stringify({ error: err.message, code: err.code }), {
              status: err.statusCode,
              headers: { "Content-Type": "application/json" },
            });
          }
          throw err;
        }
      }
      const status = await clientService.getAttendanceStatus("user-catchup", "pixel_tinker");
      return new Response(JSON.stringify(status), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });

  const fetchedStatus = await client.getStatus({ classId: "pixel_tinker", slot: 1 });
  assert.equal(fetchedStatus.unlockedDayIndex, 4);
  const claimResp = await client.claimDay({
    dayIndex: 4,
    kind: "daily",
    classId: "pixel_tinker",
    slot: 1,
  });
  assert.equal(claimResp.claim.dayIndex, 4);
  assert.equal(syncedSaveVersion, 0, "Daily claim does not rewrite save");
  assert.ok(fetchCalls[1].idempotencyKey && fetchCalls[1].idempotencyKey.length === 36);

  // Advance to Day 6 (skipping Day 5) and test catch-up claim triggers onSaveSync with deducted gold
  catchupStore.seedSave("user-catchup", makeTestSave("pixel_tinker", 200, true), 4);
  catchupNowMs += 2 * 24 * 60 * 60 * 1000;
  const catchupClientResp = await client.claimDay({
    dayIndex: 5,
    kind: "catchup",
    classId: "pixel_tinker",
    slot: 1,
  });
  assert.equal(catchupClientResp.claim.dayIndex, 5);
  assert.equal(syncedSaveVersion, 5, "Catch-up claim invokes onSaveSync with bumped version");
  assert.equal(syncedGold, 150, "Catch-up claim syncs deducted gold (200 - 50 = 150)");

  await assert.rejects(
    () =>
      client.claimDay({
        dayIndex: 7,
        kind: "daily",
        classId: "pixel_tinker",
      }),
    (err: unknown) => err instanceof AttendanceApiError && err.status === 403 && err.code === "DAY_LOCKED_FUTURE"
  );
  results.push("PASS · Phase 7 AttendanceClient REST, catch-up onSaveSync & error mapping");

  // 7. SQL Migration Security & Unique Constraint Invariants
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const relativeSqlPath = path.join(repoRoot, "supabase/migrations/20261204111000_phase7_attendance.sql");
  const sqlPath = existsSync(relativeSqlPath)
    ? relativeSqlPath
    : path.resolve("supabase/migrations/20261204111000_phase7_attendance.sql");
  const sql = readFileSync(sqlPath, "utf8");
  const sqlLower = sql.toLowerCase();
  assert.ok(sqlLower.includes("create table public.player_attendance_cycles"));
  assert.ok(sqlLower.includes("create table public.player_attendance_claims"));
  assert.ok(sqlLower.includes("create table public.attendance_idempotency_keys"));
  assert.ok(sqlLower.includes("unique (user_id, cycle_id, day_index)"));
  assert.ok(sqlLower.includes("check (day_index between 1 and 7)"));
  assert.ok(sqlLower.includes("check (claim_kind in ('daily', 'catchup'))"));
  assert.ok(sqlLower.includes("alter table public.player_attendance_cycles enable row level security"));
  assert.ok(sqlLower.includes("alter table public.player_attendance_claims enable row level security"));
  assert.ok(sqlLower.includes("alter table public.attendance_idempotency_keys enable row level security"));
  assert.ok(sqlLower.includes("from public, anon, authenticated"));
  assert.ok(sqlLower.includes("grant select on public.player_attendance_cycles, public.player_attendance_claims to authenticated"));
  assert.ok(sqlLower.includes("security definer"));
  assert.ok(sqlLower.includes("set search_path = public, pg_temp"));
  assert.ok(sqlLower.includes("create or replace function public.claim_attendance_day_atomic"));
  assert.ok(sqlLower.includes("(now() at time zone 'asia/ho_chi_minh')::date"));
  results.push("PASS · Phase 7 Attendance SQL migration constraints, RLS & UTC+7 RPC invariants");
}

const isDirectEntry =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.includes("phase7AttendanceTests"));

if (isDirectEntry) {
  const results: string[] = [];
  runPhase7AttendanceTests(results)
    .then(() => {
      for (const line of results) {
        console.log(line);
      }
      console.log(`ALL PHASE 7 ATTENDANCE TESTS PASSED (${results.length}/${results.length})`);
    })
    .catch((err) => {
      console.error("PHASE 7 ATTENDANCE TEST FAILED:", err);
      process.exitCode = 1;
    });
}
