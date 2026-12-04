import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  GIFT_CODE_NON_AMBIGUOUS_ALPHABET,
  GiftCodeService,
  GiftCodeServiceError,
  InMemoryMailboxDeliveryPort,
  MemoryGiftCodeStore,
  SupabaseGiftCodeStore,
  type DeliverGiftCodeMailInput,
  type DeliverGiftCodeMailResult,
  type GiftCodeRewardItem,
  type MailboxDeliveryPort,
} from "../server/giftCodeService";
import { ITEMS } from "../src/data/items";
import type { ItemDef, ItemInstance, SaveDataV3 } from "../src/data/types";
import { GiftCodeApiError, GiftCodeClient } from "../src/net/giftCodeClient";
import { sanitizeSaveData } from "../src/systems/saveSystem";

function makeBaseSave(bagCapacity = 40, level = 10): SaveDataV3 {
  const save = sanitizeSaveData({
    version: 3,
    savedAt: 1_700_000_000_000,
    mapId: "town",
    classId: "prism_knight",
    player: {
      name: "GiftTester",
      x: 1200,
      y: 1200,
      hp: 200,
      level,
      xp: 0,
      xpNext: 500,
      gold: 100,
      overdrive: 0,
      respawnWaypointId: "wp_town",
    },
    equipment: {},
    bag: [],
    bagCapacity,
    backpackTier: Math.max(0, Math.floor((bagCapacity - 40) / 10)),
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    quests: {},
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0 },
  });
  assert.ok(save, "Base save must sanitize cleanly");
  return save;
}

interface StoredMail {
  id: string;
  userId: string;
  title: string;
  body: string;
  gold: number;
  goldClaimed: boolean;
  items: GiftCodeRewardItem[];
  claimedIndices: Set<number>;
}

/** Full-bag-safe simulated Phase 7 Mailbox verifying zero item loss on full inventories. */
class FullBagSafeMailboxPort implements MailboxDeliveryPort {
  readonly mails = new Map<string, StoredMail>();
  private nextUid = 9000;

  async deliverGiftCodeMail(input: DeliverGiftCodeMailInput): Promise<DeliverGiftCodeMailResult> {
    const id = randomUUID();
    this.mails.set(id, {
      id,
      userId: input.userId,
      title: input.title,
      body: input.body,
      gold: input.rewards.gold ?? 0,
      goldClaimed: false,
      items: (input.rewards.items ?? []).map((item) => ({ ...item })),
      claimedIndices: new Set<number>(),
    });
    return { mailId: id, expiresAt: input.expiresAt };
  }

  claimIntoSave(mailId: string, save: SaveDataV3): {
    claimedGold: number;
    claimedItems: ItemInstance[];
    remainingItems: GiftCodeRewardItem[];
    partialClaim: boolean;
    fullyClaimed: boolean;
  } {
    const mail = this.mails.get(mailId);
    assert.ok(mail, "Mail must exist in mailbox");

    let claimedGold = 0;
    if (!mail.goldClaimed && mail.gold > 0) {
      save.player.gold = Math.min(1_000_000_000, save.player.gold + mail.gold);
      claimedGold = mail.gold;
      mail.goldClaimed = true;
    }

    const capacity = save.bagCapacity ?? 40;
    const claimedItems: ItemInstance[] = [];
    const remainingItems: GiftCodeRewardItem[] = [];

    for (let idx = 0; idx < mail.items.length; idx += 1) {
      if (mail.claimedIndices.has(idx)) continue;
      const entry: GiftCodeRewardItem = mail.items[idx];
      const def: ItemDef | undefined = ITEMS[entry.defId];
      assert.ok(def, `Item ${entry.defId} must exist`);

      if (def.category !== "equipment") {
        const existingStack = save.bag.find(
          (b) => b.defId === entry.defId && b.qty + entry.qty <= 9999
        );
        if (existingStack) {
          existingStack.qty += entry.qty;
          mail.claimedIndices.add(idx);
          claimedItems.push({ ...existingStack, qty: entry.qty });
          continue;
        }
      }

      if (save.bag.length < capacity) {
        this.nextUid += 1;
        const created: ItemInstance = {
          uid: `mail_${this.nextUid}`,
          defId: entry.defId,
          qty: entry.qty,
          enhanceLevel: entry.enhanceLevel ?? 0,
          ...(entry.infusedElement ? { infusedElement: entry.infusedElement } : {}),
          ...(entry.bonusStats ? { bonusStats: { ...entry.bonusStats } } : {}),
        };
        save.bag.push(created);
        mail.claimedIndices.add(idx);
        claimedItems.push(created);
      } else {
        remainingItems.push(entry);
      }
    }

    const fullyClaimed =
      (mail.gold <= 0 || mail.goldClaimed) && mail.claimedIndices.size === mail.items.length;
    const partialClaim = !fullyClaimed && (claimedGold > 0 || claimedItems.length > 0);
    return { claimedGold, claimedItems, remainingItems, partialClaim, fullyClaimed };
  }
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"' && csvText[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

async function expectGiftCodeError(
  promise: Promise<unknown>,
  expectedStatus: number,
  expectedErrorCode: string
): Promise<GiftCodeServiceError> {
  try {
    await promise;
    assert.fail(`Expected GiftCodeServiceError(${expectedStatus}, ${expectedErrorCode})`);
  } catch (error) {
    assert.ok(error instanceof GiftCodeServiceError, `Expected GiftCodeServiceError, got ${String(error)}`);
    assert.equal(error.statusCode, expectedStatus, `Expected HTTP ${expectedStatus}, got ${error.statusCode}: ${error.message}`);
    assert.equal(error.errorCode, expectedErrorCode, `Expected errorCode ${expectedErrorCode}, got ${error.errorCode}`);
    return error;
  }
}

async function testNormalizationAndFormatAudit(): Promise<void> {
  const nowMs = Date.parse("2026-12-04T10:00:00Z");
  const mailbox = new InMemoryMailboxDeliveryPort();
  const service = new GiftCodeService({ mailboxPort: mailbox, nowProvider: () => nowMs });

  await service.createCode({
    code: "  spring_2026  ",
    campaign: "Spring Launch",
    rewards: { gold: 250, items: [{ defId: "pot_hp", qty: 2 }] },
    maxTotalUses: 10,
  });

  const ok = await service.redeemCode({
    userId: "user-norm",
    code: "  spring_2026 ",
    idempotencyKey: randomUUID(),
    ipOrKey: "10.0.0.1",
  });
  assert.equal(ok.code, "SPRING_2026");
  assert.equal(ok.remainingUses, 9);
  assert.equal(mailbox.mails.length, 1);

  await expectGiftCodeError(
    service.redeemCode({ userId: "user-norm", code: "ab", idempotencyKey: randomUUID() }),
    400,
    "GIFT_CODE_INVALID_FORMAT"
  );
  await expectGiftCodeError(
    service.redeemCode({ userId: "user-norm", code: "bad code!", idempotencyKey: randomUUID() }),
    400,
    "GIFT_CODE_INVALID_FORMAT"
  );
  await expectGiftCodeError(
    service.redeemCode({ userId: "user-norm", code: "MISSING_99", idempotencyKey: randomUUID() }),
    404,
    "GIFT_CODE_NOT_FOUND"
  );

  const history = await service.getRedemptionHistory({ userId: "user-norm" });
  assert.equal(history.totalRedemptions, 1);
  assert.equal(history.totalAuditLogs, 4);
  const outcomes = history.auditLogs.map((l) => l.outcome);
  assert.ok(outcomes.includes("redeemed"));
  assert.ok(outcomes.includes("invalid_format"));
  assert.ok(outcomes.includes("not_found"));
}

async function testRateLimitingSlidingWindow(): Promise<void> {
  let nowMs = Date.parse("2026-12-04T10:00:00Z");
  const service = new GiftCodeService({
    nowProvider: () => nowMs,
    rateLimit: { windowMs: 60_000, maxUserAttempts: 5, maxKeyAttempts: 5 },
  });

  await service.createCode({
    code: "RATE_OK",
    rewards: { gold: 100 },
    maxTotalUses: 20,
  });

  // 5 attempts inside 10s succeed or return 404, 6th returns 429 with retryAfterSeconds
  for (let i = 0; i < 5; i += 1) {
    nowMs += 1_000;
    await expectGiftCodeError(
      service.redeemCode({
        userId: "spammer-1",
        code: `GUESS_${i}`,
        idempotencyKey: randomUUID(),
        ipOrKey: "198.51.100.10",
      }),
      404,
      "GIFT_CODE_NOT_FOUND"
    );
  }

  const err429 = await expectGiftCodeError(
    service.redeemCode({
      userId: "spammer-1",
      code: "RATE_OK",
      idempotencyKey: randomUUID(),
      ipOrKey: "198.51.100.10",
    }),
    429,
    "GIFT_CODE_RATE_LIMITED"
  );
  assert.ok((err429.retryAfterSeconds ?? 0) >= 50, "Retry-After seconds must be reported");
  assert.ok(err429.message.includes("giây"), "Vietnamese retry-after guidance expected");

  // Shared IP / key throttles distinct users once key quota is exhausted
  for (let i = 0; i < 5; i += 1) {
    await expectGiftCodeError(
      service.redeemCode({
        userId: `shared-ip-user-${i}`,
        code: `NOPE_${i}`,
        idempotencyKey: randomUUID(),
        ipOrKey: "203.0.113.77",
      }),
      404,
      "GIFT_CODE_NOT_FOUND"
    );
  }
  await expectGiftCodeError(
    service.redeemCode({
      userId: "shared-ip-user-6",
      code: "RATE_OK",
      idempotencyKey: randomUUID(),
      ipOrKey: "203.0.113.77",
    }),
    429,
    "GIFT_CODE_RATE_LIMITED"
  );

  // Sliding window recovers once 60s elapse after the first attempt
  nowMs += 60_001;
  const recovered = await service.redeemCode({
    userId: "spammer-1",
    code: "RATE_OK",
    idempotencyKey: randomUUID(),
    ipOrKey: "198.51.100.10",
  });
  assert.equal(recovered.ok, true);

  const logs = await service.getRedemptionHistory({ outcome: "rate_limited" });
  assert.equal(logs.totalAuditLogs, 2);
}

async function testEligibilityAndLifecycleStates(): Promise<void> {
  let nowMs = Date.parse("2026-12-04T12:00:00Z");
  const serverProfiles = new Map<string, { level: number; accountCreatedAt: string | null }>([
    ["low-lvl", { level: 4, accountCreatedAt: new Date(nowMs - 72 * 3_600_000).toISOString() }],
    ["young-acc", { level: 15, accountCreatedAt: new Date(nowMs - 5 * 3_600_000).toISOString() }],
    ["eligible", { level: 12, accountCreatedAt: new Date(nowMs - 48 * 3_600_000).toISOString() }],
  ]);

  const service = new GiftCodeService({
    nowProvider: () => nowMs,
    eligibilityProvider: {
      async getPlayerContext(userId) {
        const entry = serverProfiles.get(userId);
        return entry ? { userId, ...entry } : null;
      },
    },
  });

  await service.createCode({
    code: "VET_ONLY",
    rewards: { gold: 500 },
    maxTotalUses: 10,
    minLevel: 10,
    minAccountAgeHours: 24,
  });

  // Even if caller supplies playerLevel: 99, server eligibilityProvider wins!
  await expectGiftCodeError(
    service.redeemCode({
      userId: "low-lvl",
      code: "VET_ONLY",
      idempotencyKey: randomUUID(),
      playerLevel: 99,
    }),
    403,
    "GIFT_CODE_LEVEL_TOO_LOW"
  );

  await expectGiftCodeError(
    service.redeemCode({
      userId: "young-acc",
      code: "VET_ONLY",
      idempotencyKey: randomUUID(),
    }),
    403,
    "GIFT_CODE_ACCOUNT_TOO_YOUNG"
  );

  const vetOk = await service.redeemCode({
    userId: "eligible",
    code: "VET_ONLY",
    idempotencyKey: randomUUID(),
  });
  assert.equal(vetOk.ok, true);

  // Future startsAt & past expiresAt
  await service.createCode({
    code: "COMING_SOON",
    rewards: { gold: 100 },
    maxTotalUses: 5,
    startsAt: new Date(nowMs + 3_600_000).toISOString(),
  });
  await expectGiftCodeError(
    service.redeemCode({ userId: "eligible", code: "COMING_SOON", idempotencyKey: randomUUID() }),
    400,
    "GIFT_CODE_NOT_STARTED"
  );

  await service.createCode({
    code: "PAST_DUE",
    rewards: { gold: 100 },
    maxTotalUses: 5,
    expiresAt: new Date(nowMs - 1_000).toISOString(),
  });
  await expectGiftCodeError(
    service.redeemCode({ userId: "eligible", code: "PAST_DUE", idempotencyKey: randomUUID() }),
    410,
    "GIFT_CODE_EXPIRED"
  );

  // Disable toggle immediately blocks and re-enabling restores redemption
  await service.createCode({ code: "TOGGLE_ME", rewards: { gold: 50 }, maxTotalUses: 5 });
  const disabledRow = await service.disableCode("TOGGLE_ME", true);
  assert.equal(disabledRow.disabled, true);
  assert.ok(disabledRow.disabledAt);
  await expectGiftCodeError(
    service.redeemCode({ userId: "eligible", code: "TOGGLE_ME", idempotencyKey: randomUUID() }),
    410,
    "GIFT_CODE_DISABLED"
  );
  const reenabledRow = await service.disableCode("TOGGLE_ME", false);
  assert.equal(reenabledRow.disabled, false);
  assert.equal(reenabledRow.disabledAt, null);
  const toggleOk = await service.redeemCode({
    userId: "eligible",
    code: "TOGGLE_ME",
    idempotencyKey: randomUUID(),
  });
  assert.equal(toggleOk.ok, true);
}

async function testConcurrent5WayRaceAndDuplicateBlock(): Promise<void> {
  const mailboxMails: DeliverGiftCodeMailInput[] = [];
  const asyncMailbox: MailboxDeliveryPort = {
    async deliverGiftCodeMail(input) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      mailboxMails.push(input);
      return { mailId: randomUUID(), expiresAt: input.expiresAt };
    },
  };
  const service = new GiftCodeService({ mailboxPort: asyncMailbox });
  await service.createCode({
    code: "LAST_ONE",
    rewards: { gold: 1000, items: [{ defId: "mat_prism_shard", qty: 5 }] },
    maxTotalUses: 1,
  });

  // 5 distinct users race onto a 1-use code simultaneously
  const users = ["race-u1", "race-u2", "race-u3", "race-u4", "race-u5"];
  const raceResults = await Promise.allSettled(
    users.map((userId) =>
      service.redeemCode({
        userId,
        code: "LAST_ONE",
        idempotencyKey: randomUUID(),
      })
    )
  );

  const successes = raceResults.filter((r) => r.status === "fulfilled");
  const failures = raceResults.filter((r) => r.status === "rejected");
  assert.equal(successes.length, 1, "Strictly 1 user must win the 1-remaining-use race");
  assert.equal(failures.length, 4, "Exactly 4 users must receive exhausted error");
  for (const failed of failures) {
    assert.ok(failed.status === "rejected");
    assert.ok(failed.reason instanceof GiftCodeServiceError);
    assert.equal(failed.reason.statusCode, 410);
    assert.equal(failed.reason.errorCode, "GIFT_CODE_EXHAUSTED");
  }
  assert.equal(mailboxMails.length, 1);
  const codeSnapshot = await service.getCode("LAST_ONE");
  assert.equal(codeSnapshot?.usedCount, 1);

  // Same user racing twice concurrently with DIFFERENT idempotency keys
  await service.createCode({
    code: "PER_USER_ONCE",
    rewards: { gold: 300 },
    maxTotalUses: 50,
  });
  const key1 = randomUUID();
  const key2 = randomUUID();
  const sameUserRace = await Promise.allSettled([
    service.redeemCode({ userId: "dup-user", code: "PER_USER_ONCE", idempotencyKey: key1 }),
    service.redeemCode({ userId: "dup-user", code: "PER_USER_ONCE", idempotencyKey: key2 }),
  ]);
  const dupSuccesses = sameUserRace.filter((r) => r.status === "fulfilled");
  const dupFailures = sameUserRace.filter((r) => r.status === "rejected");
  assert.equal(dupSuccesses.length, 1, "Same user racing twice only succeeds once");
  assert.equal(dupFailures.length, 1);
  assert.ok(dupFailures[0].status === "rejected");
  assert.ok(dupFailures[0].reason instanceof GiftCodeServiceError);
  assert.equal(dupFailures[0].reason.statusCode, 409);
  assert.equal(dupFailures[0].reason.errorCode, "GIFT_CODE_ALREADY_REDEEMED");

  // Same user retrying with the SAME winning idempotency key replays cleanly without double mail
  const winningKey =
    sameUserRace[0].status === "fulfilled" ? key1 : key2;
  const replay = await service.redeemCode({
    userId: "dup-user",
    code: "PER_USER_ONCE",
    idempotencyKey: winningKey,
  });
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.mailId, (dupSuccesses[0] as PromiseFulfilledResult<{ mailId: string }>).value.mailId);
  assert.equal(mailboxMails.length, 2);

  // Reusing same idempotency key for a different code fails 409
  await expectGiftCodeError(
    service.redeemCode({
      userId: "dup-user",
      code: "LAST_ONE",
      idempotencyKey: winningKey,
    }),
    409,
    "GIFT_CODE_IDEMPOTENCY_CONFLICT"
  );
}

async function testFullBagSafeMailboxDeliveryAndRollback(): Promise<void> {
  const safeMailbox = new FullBagSafeMailboxPort();
  const service = new GiftCodeService({ mailboxPort: safeMailbox });
  await service.createCode({
    code: "FULLBAG_SAFE",
    rewards: {
      gold: 750,
      items: [
        { defId: "mat_prism_shard", qty: 5 },
        { defId: "wpn_meadow_edge", qty: 1, enhanceLevel: 3 },
      ],
    },
    maxTotalUses: 5,
  });

  // Player has 40/40 full bag (1 stackable mat_prism_shard x2 + 39 non-stackable slots)
  const fullSave = makeBaseSave(40, 12);
  fullSave.bag.push({ uid: "bag_shard", defId: "mat_prism_shard", qty: 2, enhanceLevel: 0 });
  for (let i = 0; i < 39; i += 1) {
    fullSave.bag.push({ uid: `bag_eq_${i}`, defId: "wpn_starter", qty: 1, enhanceLevel: 0 });
  }
  assert.equal(fullSave.bag.length, 40);

  const redeemed = await service.redeemCode({
    userId: "hoarder-1",
    code: "FULLBAG_SAFE",
    idempotencyKey: randomUUID(),
  });
  assert.ok(redeemed.mailId);

  // Claim while bag is 40/40: gold + stackable shard claimed; equipment preserved in mailbox!
  const firstClaim = safeMailbox.claimIntoSave(redeemed.mailId, fullSave);
  assert.equal(firstClaim.claimedGold, 750);
  assert.equal(fullSave.player.gold, 850);
  assert.equal(fullSave.bag[0].qty, 7);
  assert.equal(firstClaim.partialClaim, true);
  assert.equal(firstClaim.fullyClaimed, false);
  assert.equal(firstClaim.remainingItems.length, 1);
  assert.equal(firstClaim.remainingItems[0].defId, "wpn_meadow_edge");

  // Free 1 slot (39/40) and claim remaining equipment safely
  fullSave.bag.pop();
  const secondClaim = safeMailbox.claimIntoSave(redeemed.mailId, fullSave);
  assert.equal(secondClaim.claimedGold, 0);
  assert.equal(secondClaim.claimedItems.length, 1);
  assert.equal(secondClaim.claimedItems[0].defId, "wpn_meadow_edge");
  assert.equal(secondClaim.claimedItems[0].enhanceLevel, 3);
  assert.equal(secondClaim.fullyClaimed, true);
  assert.equal(fullSave.bag.length, 40);

  // Also test 80/80 expanded bag capacity limit
  const maxSave = makeBaseSave(80, 20);
  for (let i = 0; i < 80; i += 1) {
    maxSave.bag.push({ uid: `max_eq_${i}`, defId: "wpn_starter", qty: 1, enhanceLevel: 0 });
  }
  const redeemed80 = await service.redeemCode({
    userId: "hoarder-80",
    code: "FULLBAG_SAFE",
    idempotencyKey: randomUUID(),
  });
  const claim80 = safeMailbox.claimIntoSave(redeemed80.mailId, maxSave);
  assert.equal(claim80.claimedGold, 750);
  assert.equal(claim80.claimedItems.length, 0);
  assert.equal(claim80.remainingItems.length, 2, "At 80/80 full bag, both unmerged items remain safely in mail");

  // Verify rollback when MailboxDeliveryPort throws
  let shouldFail = true;
  const flakyPort: MailboxDeliveryPort = {
    async deliverGiftCodeMail(input) {
      if (shouldFail) throw new Error("Mailbox temporary outage");
      return safeMailbox.deliverGiftCodeMail(input);
    },
  };
  const flakyService = new GiftCodeService({ mailboxPort: flakyPort });
  await flakyService.createCode({ code: "ROLLBACK_OK", rewards: { gold: 100 }, maxTotalUses: 1 });
  await expectGiftCodeError(
    flakyService.redeemCode({ userId: "u-fail", code: "ROLLBACK_OK", idempotencyKey: randomUUID() }),
    503,
    "GIFT_CODE_MAILBOX_ERROR"
  );
  const afterFail = await flakyService.getCode("ROLLBACK_OK");
  assert.equal(afterFail?.usedCount, 0, "usedCount must roll back when mailbox delivery fails");
  shouldFail = false;
  const retryAfterOutage = await flakyService.redeemCode({
    userId: "u-fail",
    code: "ROLLBACK_OK",
    idempotencyKey: randomUUID(),
  });
  assert.equal(retryAfterOutage.ok, true);
}

async function testBulkCreationNonAmbiguousCsvAndHistory(): Promise<void> {
  const store = new MemoryGiftCodeStore();
  const service = new GiftCodeService({ store });

  await expectGiftCodeError(
    service.createCode({
      code: "BAD_ITEM",
      rewards: { items: [{ defId: "does_not_exist", qty: 1 }] },
      maxTotalUses: 5,
    }),
    400,
    "GIFT_CODE_INVALID_INPUT"
  );

  const bulk = await service.bulkCreateCodes({
    prefix: "PIX26",
    count: 15,
    randomLength: 8,
    campaign: 'Tet, "2026"',
    rewards: { gold: 300, items: [{ defId: "pot_hp_small", qty: 3 }] },
    maxTotalUses: 1,
    minLevel: 3,
  });

  assert.equal(bulk.codes.length, 15);
  assert.equal(new Set(bulk.generatedCodes).size, 15);
  const allowedChars = new Set(GIFT_CODE_NON_AMBIGUOUS_ALPHABET.split(""));
  for (const code of bulk.generatedCodes) {
    assert.ok(code.startsWith("PIX26-"), `Generated code ${code} must keep prefix`);
    const suffix = code.slice("PIX26-".length);
    assert.equal(suffix.length, 8);
    for (const ch of suffix) {
      assert.ok(allowedChars.has(ch), `Non-ambiguous code ${code} must not contain '${ch}'`);
      assert.ok(!"0O1IL".includes(ch), `Ambiguous char '${ch}' detected in ${code}`);
    }
  }

  // Redeem one generated code and verify CSV & history
  const firstCode = bulk.generatedCodes[0];
  await service.redeemCode({
    userId: "csv-user",
    code: firstCode,
    idempotencyKey: randomUUID(),
    playerLevel: 5,
  });

  const csv = await service.exportCodesCsv();
  const rows = parseCsvRows(csv);
  assert.equal(rows.length, 16, "1 header + 15 generated code rows");
  assert.equal(rows[0][0], "code");
  const redeemedCsvRow = rows.find((r) => r[0] === firstCode);
  assert.ok(redeemedCsvRow, "Redeemed code appears in CSV export");
  assert.equal(redeemedCsvRow[1], 'Tet, "2026"');
  assert.equal(redeemedCsvRow[2], "1");
  assert.equal(redeemedCsvRow[3], "1");
  assert.equal(redeemedCsvRow[4], "0");
  assert.equal(redeemedCsvRow[11], "300");

  const history = await service.getRedemptionHistory({ code: firstCode });
  assert.equal(history.totalRedemptions, 1);
  assert.equal(history.redemptions[0].userId, "csv-user");
  assert.equal(history.totalAuditLogs, 1);
  assert.equal(history.auditLogs[0].outcome, "redeemed");
}

async function testGiftCodeClientAndSqlInvariants(): Promise<void> {
  const service = new GiftCodeService({
    rateLimit: { windowMs: 60_000, maxUserAttempts: 2, maxKeyAttempts: 5 },
  });
  const adminSecret = "test-maint-token-value";

  // Simulated CoopServer HTTP adapter for GiftCodeClient verification
  const mockFetch: typeof fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const headers = new Headers(init?.headers);
    const method = (init?.method ?? "GET").toUpperCase();
    const auth = headers.get("Authorization") ?? "";
    const jsonRes = (status: number, body: unknown, extraHeaders: Record<string, string> = {}) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", ...extraHeaders },
      });

    try {
      if (url.pathname === "/api/giftcodes/redeem" && method === "POST") {
        if (auth !== "Bearer player-token-1") {
          return jsonRes(401, { error: "Unauthorized" });
        }
        const idempotencyKey = headers.get("Idempotency-Key") ?? "";
        const body = JSON.parse(String(init?.body ?? "{}")) as { code?: string; slot?: number };
        const result = await service.redeemCode({
          userId: "client-user-1",
          code: String(body.code ?? ""),
          idempotencyKey,
          characterSlot: body.slot,
          ipOrKey: "127.0.0.1",
        });
        return jsonRes(200, result);
      }

      if (url.pathname.startsWith("/api/internal/giftcodes")) {
        if (auth !== `Bearer ${adminSecret}`) {
          return jsonRes(401, { error: "Unauthorized admin" });
        }
        if (url.pathname === "/api/internal/giftcodes" && method === "POST") {
          const body = JSON.parse(String(init?.body ?? "{}"));
          return jsonRes(201, await service.createCode(body));
        }
        if (url.pathname === "/api/internal/giftcodes/bulk" && method === "POST") {
          const body = JSON.parse(String(init?.body ?? "{}"));
          return jsonRes(201, await service.bulkCreateCodes(body));
        }
        if (url.pathname === "/api/internal/giftcodes" && method === "GET") {
          return jsonRes(200, { codes: await service.listCodes() });
        }
        if (url.pathname === "/api/internal/giftcodes/export.csv" && method === "GET") {
          return new Response(await service.exportCodesCsv(), {
            status: 200,
            headers: { "Content-Type": "text/csv; charset=utf-8" },
          });
        }
        if (url.pathname === "/api/internal/giftcodes/history" && method === "GET") {
          const code = url.searchParams.get("code") ?? undefined;
          return jsonRes(200, await service.getRedemptionHistory({ code }));
        }
        const disableMatch = /^\/api\/internal\/giftcodes\/([^/]+)\/disable$/.exec(url.pathname);
        if (disableMatch && method === "POST") {
          const body = JSON.parse(String(init?.body ?? "{}")) as { disabled?: boolean };
          return jsonRes(
            200,
            await service.disableCode(decodeURIComponent(disableMatch[1]), body.disabled ?? true)
          );
        }
      }
      return jsonRes(404, { error: "Not found" });
    } catch (error) {
      if (error instanceof GiftCodeServiceError) {
        const extra: Record<string, string> = {};
        if (error.retryAfterSeconds) extra["Retry-After"] = String(error.retryAfterSeconds);
        return jsonRes(
          error.statusCode,
          {
            error: error.message,
            errorCode: error.errorCode,
            ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
          },
          extra
        );
      }
      throw error;
    }
  };

  const client = new GiftCodeClient(
    { accessToken: async () => "player-token-1" },
    mockFetch,
    "http://127.0.0.1:8787",
    () => adminSecret
  );

  const created = await client.createCode({
    code: "CLIENT_2026",
    campaign: "ClientTest",
    rewards: { gold: 400 },
    maxTotalUses: 5,
  });
  assert.equal(created.code, "CLIENT_2026");

  const redeemed = await client.redeemCode("  client_2026 ");
  assert.equal(redeemed.code, "CLIENT_2026");
  assert.equal(redeemed.remainingUses, 4);

  const bulk = await client.bulkCreateCodes({
    prefix: "CLI",
    count: 3,
    rewards: { gold: 50 },
  });
  assert.equal(bulk.generatedCodes.length, 3);

  const list = await client.listCodes();
  assert.equal(list.codes.length, 4);

  const toggled = await client.disableCode("CLIENT_2026", true);
  assert.equal(toggled.disabled, true);

  // 2nd attempt hits disabled (410), 3rd attempt hits rate limit (429 with Retry-After)
  await assert.rejects(
    () => client.redeemCode("CLIENT_2026"),
    (err: unknown) =>
      err instanceof GiftCodeApiError && err.status === 410 && err.errorCode === "GIFT_CODE_DISABLED"
  );
  await assert.rejects(
    () => client.redeemCode("CLIENT_2026"),
    (err: unknown) =>
      err instanceof GiftCodeApiError &&
      err.status === 429 &&
      err.errorCode === "GIFT_CODE_RATE_LIMITED" &&
      (err.retryAfterSeconds ?? 0) >= 1
  );

  const csv = await client.exportCodesCsv();
  assert.ok(csv.includes("CLIENT_2026"));

  const hist = await client.getRedemptionHistory({ code: "CLIENT_2026" });
  assert.equal(hist.totalRedemptions, 1);
  assert.ok(hist.totalAuditLogs >= 3);

  // Verify SQL migration invariants
  const sqlPath = path.join(process.cwd(), "supabase", "migrations", "20261204113000_phase7_giftcodes.sql");
  assert.equal(fs.existsSync(sqlPath), true, "SQL migration file must exist");
  const sql = fs.readFileSync(sqlPath, "utf8").toLowerCase();
  for (const needle of [
    "create table public.gift_codes",
    "create table public.gift_code_redemptions",
    "create table public.gift_code_audit_logs",
    "unique (code, user_id)",
    "enable row level security",
    "revoke all on public.gift_codes, public.gift_code_redemptions, public.gift_code_audit_logs",
    "from public, anon, authenticated",
    "to service_role",
    "create or replace function public.redeem_gift_code_atomic",
    "security definer",
    "set search_path = public, pg_temp",
    "for update",
    "insert into public.player_mailbox",
    "insert into public.gift_code_audit_logs",
  ]) {
    assert.ok(sql.includes(needle), `SQL migration must include '${needle}'`);
  }
}

async function testSupabaseGiftCodeStoreMapping(): Promise<void> {
  const rpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];
  const auditInserts: Array<Record<string, unknown>> = [];
  let rpcResponse: unknown = {
    ok: true,
    idempotentReplay: true,
    code: "SUPA_TEST",
    campaign: "SupaCampaign",
    redemptionId: "red-1",
    mailId: "mail-1",
    rewards: { gold: 500 },
    remainingUses: 4,
    message: "OK",
  };

  const mockSupabaseClient = {
    async rpc(fn: string, params: Record<string, unknown>) {
      rpcCalls.push({ fn, params });
      return { data: rpcResponse, error: null };
    },
    from(table: string) {
      return {
        insert(payload: Record<string, unknown>) {
          if (table === "gift_code_audit_logs") {
            auditInserts.push(payload);
            return Promise.resolve({ error: null });
          }
          return {
            select() {
              return {
                single() {
                  return Promise.resolve({ data: payload, error: null });
                },
              };
            },
          };
        },
      };
    },
  };

  const store = new SupabaseGiftCodeStore(mockSupabaseClient as never);
  const service = new GiftCodeService({
    store,
    rateLimit: { windowMs: 60_000, maxUserAttempts: 1, maxKeyAttempts: 5 },
  });

  const replayResult = await service.redeemCode({
    userId: "supa-user-1",
    code: " supa_test ",
    idempotencyKey: randomUUID(),
    ipOrKey: "10.0.0.9",
  });
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0].fn, "redeem_gift_code_atomic");
  assert.equal(replayResult.idempotentReplay, true);
  assert.equal(replayResult.mailId, "mail-1");

  // Rate limit still fires before RPC and records rate_limited audit log in Supabase mode
  await expectGiftCodeError(
    service.redeemCode({
      userId: "supa-user-1",
      code: "SUPA_TEST",
      idempotencyKey: randomUUID(),
      ipOrKey: "10.0.0.9",
    }),
    429,
    "GIFT_CODE_RATE_LIMITED"
  );
  assert.equal(rpcCalls.length, 1, "Rate-limited request must not hit RPC");
  assert.equal(auditInserts.length, 1);
  assert.equal(auditInserts[0].outcome, "rate_limited");

  // Structured RPC error maps cleanly to GiftCodeServiceError
  rpcResponse = {
    ok: false,
    statusCode: 410,
    errorCode: "GIFT_CODE_EXHAUSTED",
    message: "Mã quà tặng đã hết lượt sử dụng.",
  };
  await expectGiftCodeError(
    service.redeemCode({
      userId: "supa-user-2",
      code: "SUPA_TEST",
      idempotencyKey: randomUUID(),
    }),
    410,
    "GIFT_CODE_EXHAUSTED"
  );
}

export async function runPhase7GiftCodeTests(results: string[] = []): Promise<void> {
  await testNormalizationAndFormatAudit();
  await testRateLimitingSlidingWindow();
  await testEligibilityAndLifecycleStates();
  await testConcurrent5WayRaceAndDuplicateBlock();
  await testFullBagSafeMailboxDeliveryAndRollback();
  await testBulkCreationNonAmbiguousCsvAndHistory();
  await testGiftCodeClientAndSqlInvariants();
  await testSupabaseGiftCodeStoreMapping();

  const summary =
    "PASS · Phase 7.7–7.8 Gift Codes (Rate Limit 429, Eligibility, 5-Way Concurrency Race, Duplicate Block, Full-Bag Mailbox Safety, Bulk/CSV Admin, Client & SQL)";
  results.push(summary);
  console.log(summary);
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.includes("phase7GiftCodeTests"));
if (isDirectExecution) {
  runPhase7GiftCodeTests().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
