/**
 * Phase 7.9 — LiveOps end-to-end hardening suite.
 *
 * Boots a real `startCoopServer` (HTTP + WS Gateway) over an in-memory repository and
 * verifies, through the public player/admin clients only:
 *  a) duplicate-claim resistance (Attendance daily + catch-up, Event tasks/milestones, Mailbox claim/claim-all)
 *  b) client clock tampering is ignored (server UTC+7 midnight + event windows are authoritative)
 *  c) Promise.all races on a 1-use gift code and a stock=1 event shop offer
 *  d) exhausted / expired / not-started / minLevel / minAccountAge gift codes + 429 Retry-After
 *  e) full-bag (40 & 80 slots) safety across Attendance, Events, Gift Codes and partial Mailbox claims,
 *     with WS save_sync keeping the client save version in lockstep (zero 409s).
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import WebSocket from "ws";
import { startCoopServer, type RunningCoopServer } from "../server/coopServer";
import { PlayerDataError, type PlayerDataRepository, type PlayerSaveRecord } from "../server/playerDataRepository";
import { SAMPLE_FESTIVAL_EVENT, type GameEventDefinition } from "../src/data/eventDefinitions";
import type { ClassId, ItemInstance, SaveDataV2 } from "../src/data/types";
import { AttendanceApiError, AttendanceClient } from "../src/net/attendanceClient";
import type { WebSocketLike } from "../src/net/coopClient";
import { EventApiError, EventClient } from "../src/net/eventClient";
import { GameGatewayClient } from "../src/net/gameGatewayClient";
import { GiftCodeApiError, GiftCodeClient } from "../src/net/giftCodeClient";
import { MailboxApiError, MailboxClient } from "../src/net/mailboxClient";
import { sanitizeSaveData } from "../src/systems/saveSystem";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

interface TestAccount {
  token: string;
  userId: string;
  username: string;
  createdAt: string;
}

interface SaveOptions {
  level?: number;
  gold?: number;
  classId?: ClassId;
  bag?: ItemInstance[];
  bagCapacity?: 40 | 50 | 60 | 70 | 80;
}

function fillerBag(count: number, prefix: string): ItemInstance[] {
  return Array.from({ length: count }, (_, idx) => ({
    uid: `${prefix}_${idx}`,
    defId: "wpn_starter",
    qty: 1,
    enhanceLevel: 0,
  }));
}

function makeSave(options: SaveOptions = {}): SaveDataV2 {
  const bagCapacity = options.bagCapacity ?? 40;
  const save = sanitizeSaveData({
    version: 3,
    savedAt: 1_796_900_000_000,
    mapId: "town",
    classId: options.classId ?? "prism_knight",
    player: {
      name: "LiveOpsQA",
      x: 1200,
      y: 1200,
      hp: 200,
      level: options.level ?? 10,
      xp: 0,
      xpNext: 500,
      gold: options.gold ?? 100,
      overdrive: 0,
      respawnWaypointId: "wp_town",
    },
    equipment: {},
    bag: options.bag ?? [],
    bagCapacity,
    backpackTier: (bagCapacity - 40) / 10,
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    quests: {},
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0 },
  });
  if (!save) throw new Error("phase7Tests: failed to build sanitized save");
  return save;
}

class LiveOpsHarness {
  readonly saves = new Map<string, PlayerSaveRecord>();
  readonly accounts = new Map<string, TestAccount>();
  nowMs: number;
  server!: RunningCoopServer;
  apiBase = "";
  private readonly gateways: GameGatewayClient[] = [];

  constructor(startIso: string) {
    this.nowMs = Date.parse(startIso);
  }

  addPlayer(key: string, save: SaveDataV2, accountAgeMs = 365 * DAY_MS): TestAccount {
    const account: TestAccount = {
      token: `tok-p79-${key}-valid-token-0123456789`,
      userId: `p79-${key}`,
      username: `QA_${key}`.slice(0, 20),
      createdAt: new Date(this.nowMs - accountAgeMs).toISOString(),
    };
    this.accounts.set(account.token, account);
    this.saves.set(account.userId, { save, version: 1, updatedAt: new Date(this.nowMs).toISOString() });
    return account;
  }

  /** Simulates an authoritative out-of-band save mutation (e.g. selling items at a merchant). */
  mutateSave(userId: string, mutate: (save: SaveDataV2) => void): PlayerSaveRecord {
    const cur = this.saves.get(userId);
    if (!cur) throw new Error(`phase7Tests: missing save for ${userId}`);
    const nextSave = structuredClone(cur.save);
    mutate(nextSave);
    const next: PlayerSaveRecord = {
      save: sanitizeSaveData(nextSave)!,
      version: cur.version + 1,
      updatedAt: new Date(this.nowMs).toISOString(),
    };
    this.saves.set(userId, next);
    return next;
  }

  saveOf(userId: string): PlayerSaveRecord {
    const rec = this.saves.get(userId);
    if (!rec) throw new Error(`phase7Tests: missing save for ${userId}`);
    return rec;
  }

  async start(rateLimit: { maxUserAttempts: number; maxKeyAttempts: number }): Promise<void> {
    const repo: PlayerDataRepository = {
      getUsername: async (userId) =>
        Array.from(this.accounts.values()).find((acc) => acc.userId === userId)?.username ?? null,
      getAccountCreatedAt: async (userId) =>
        Array.from(this.accounts.values()).find((acc) => acc.userId === userId)?.createdAt ?? null,
      getSave: async (userId, slot) => {
        const rec = slot === 1 ? this.saves.get(userId) : undefined;
        return rec ? structuredClone(rec) : null;
      },
      putSave: async (userId, slot, save, expectedVersion) => {
        if (slot !== 1) throw new PlayerDataError("Ô nhân vật không hợp lệ.", 400);
        const cur = this.saves.get(userId);
        if (!cur || cur.version !== expectedVersion) {
          throw new PlayerDataError("Phiên bản save đã thay đổi.", 409);
        }
        const cleaned = sanitizeSaveData(save);
        if (!cleaned) throw new PlayerDataError("Save không hợp lệ.", 400);
        const next: PlayerSaveRecord = {
          save: cleaned,
          version: cur.version + 1,
          updatedAt: new Date(this.nowMs).toISOString(),
        };
        this.saves.set(userId, next);
        return structuredClone(next);
      },
      cleanupExpiredIdempotencyKeys: async () => 0,
    };
    const clock = () => this.nowMs;
    this.server = await startCoopServer(0, "127.0.0.1", {
      repository: repo,
      accountVerifier: {
        getUserId: async (token: string) => this.accounts.get(token)?.userId ?? null,
      },
      mailboxClock: clock,
      attendanceClock: clock,
      eventClock: clock,
      giftCodeClock: clock,
      giftCodeRateLimit: { windowMs: 60_000, ...rateLimit },
    });
    this.apiBase = `http://127.0.0.1:${this.server.port}`;
  }

  async connectGateway(account: TestAccount): Promise<Array<{ version: number; reason: string; bagCount: number; gold: number }>> {
    const syncs: Array<{ version: number; reason: string; bagCount: number; gold: number }> = [];
    const gw = new GameGatewayClient(
      {
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: () => {},
        onError: () => {},
        onSaveSync: (sync) => {
          syncs.push({
            version: sync.version,
            reason: sync.reason,
            bagCount: sync.save.bag.length,
            gold: sync.save.player.gold,
          });
        },
      },
      () => new WebSocket(`ws://127.0.0.1:${this.server.port}`) as unknown as WebSocketLike
    );
    await gw.connect("aethel-1", "town", account.token);
    this.gateways.push(gw);
    return syncs;
  }

  attendance(account: TestAccount): AttendanceClient {
    return new AttendanceClient({ account: { accessToken: async () => account.token }, apiBase: this.apiBase });
  }

  mailbox(account: TestAccount): MailboxClient {
    return new MailboxClient({ accessToken: async () => account.token }, { apiBase: this.apiBase });
  }

  events(account: TestAccount): EventClient {
    return new EventClient({ accessToken: async () => account.token }, fetch, this.apiBase);
  }

  giftCodes(account: TestAccount): GiftCodeClient {
    return new GiftCodeClient({ accessToken: async () => account.token }, fetch, this.apiBase);
  }

  async upsertEvent(overrides: Partial<GameEventDefinition> & Pick<GameEventDefinition, "id">): Promise<void> {
    await this.server.eventService.upsertEventFromJson({
      ...structuredClone(SAMPLE_FESTIVAL_EVENT),
      startsAt: new Date(this.nowMs - HOUR_MS).toISOString(),
      endsAt: new Date(this.nowMs + 6 * HOUR_MS).toISOString(),
      enabled: true,
      ...overrides,
    });
  }

  async close(): Promise<void> {
    for (const gw of this.gateways) gw.disconnect();
    await this.server?.close();
  }
}

function countFulfilled(results: PromiseSettledResult<unknown>[]): number {
  return results.filter((r) => r.status === "fulfilled").length;
}

function rejectionStatuses(results: PromiseSettledResult<unknown>[]): number[] {
  return results
    .filter((r): r is PromiseRejectedResult => r.status === "rejected")
    .map((r) => (r.reason as { status?: number }).status ?? -1);
}

async function waitFor(predicate: () => boolean, timeoutMs = 1_500): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) throw new Error("phase7Tests: waitFor timed out");
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}

// ---------------------------------------------------------------------------
// a) + b) Duplicate claims & client clock tampering
// ---------------------------------------------------------------------------
async function testDuplicateClaimsAndClockTamper(results: string[]): Promise<void> {
  const h = new LiveOpsHarness("2026-12-14T23:58:00+07:00");
  const hero = h.addPlayer("dup", makeSave({ gold: 500, classId: "chroma_mage" }));
  await h.start({ maxUserAttempts: 50, maxKeyAttempts: 500 });
  try {
    const att = h.attendance(hero);
    const mail = h.mailbox(hero);
    const ev = h.events(hero);

    // --- Attendance: client-supplied dates/headers never unlock future days -----------------
    const status1 = await att.getStatus();
    assert.equal(status1.serverDateUtc7, "2026-12-14");
    const tampered = await fetch(`${h.apiBase}/api/attendance/claim`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${hero.token}`,
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
        "x-client-date": "2026-12-20",
        "x-client-time": "2026-12-20T12:00:00+07:00",
        Date: "Sun, 20 Dec 2026 05:00:00 GMT",
      },
      body: JSON.stringify({ dayIndex: 2, kind: "daily", clientNow: "2026-12-20T12:00:00Z" }),
    });
    assert.equal(tampered.status, 403, "Tampered client clock cannot unlock Day 2 before server UTC+7 midnight");

    const dailyRace = await Promise.allSettled(
      Array.from({ length: 4 }, () => att.claimDay({ dayIndex: 1, kind: "daily" }))
    );
    assert.equal(countFulfilled(dailyRace), 1, "Concurrent Day 1 claims grant exactly once");
    assert.ok(rejectionStatuses(dailyRace).every((s) => s === 409));
    await assert.rejects(
      () => att.claimDay({ dayIndex: 1, kind: "daily" }),
      (err: unknown) => err instanceof AttendanceApiError && err.status === 409 && err.code === "ALREADY_CLAIMED"
    );

    // Cross server UTC+7 midnight (16:59Z -> 17:01Z): Day 2 unlocks only via the server clock.
    h.nowMs = Date.parse("2026-12-14T16:59:30Z"); // 23:59:30 UTC+7
    assert.equal((await att.getStatus()).unlockedDayIndex, 1, "23:59:30 UTC+7 remains on Day 1");
    h.nowMs = Date.parse("2026-12-14T17:01:00Z"); // 00:01:00 UTC+7 on 2026-12-15
    const status2 = await att.getStatus();
    assert.equal(status2.serverDateUtc7, "2026-12-15");
    assert.equal(status2.days[1]?.status, "available");
    const day2Key = randomUUID();
    const day2 = await att.claimDay({ dayIndex: 2, kind: "daily" }, day2Key);
    const day2Replay = await att.claimDay({ dayIndex: 2, kind: "daily" }, day2Key);
    assert.equal(day2Replay.idempotentReplay, true);
    assert.equal(day2Replay.mailId, day2.mailId, "Idempotent replay returns the original mail");

    // Skip a day -> Day 3 catch-up costs gold exactly once even under a concurrent burst.
    h.nowMs = Date.parse("2026-12-17T08:00:00+07:00");
    const goldBefore = h.saveOf(hero.userId).save.player.gold;
    const catchupRace = await Promise.allSettled(
      Array.from({ length: 3 }, () => att.claimDay({ dayIndex: 3, kind: "catchup" }))
    );
    assert.equal(countFulfilled(catchupRace), 1, "Concurrent catch-up claims deduct gold exactly once");
    const catchupWin = catchupRace.find((r) => r.status === "fulfilled") as PromiseFulfilledResult<
      Awaited<ReturnType<AttendanceClient["claimDay"]>>
    >;
    const goldSpent = catchupWin.value.claim.goldSpent;
    assert.ok(goldSpent > 0);
    assert.equal(h.saveOf(hero.userId).save.player.gold, goldBefore - goldSpent);

    // Drain the 3 attendance mails first so the duplicate-mail race isolates the new mail cleanly.
    const attDrained = await mail.claimAll(randomUUID());
    assert.equal(attDrained.claimedMailCount, 3, "Three attendance mails drained before mail race");

    // --- Mailbox: concurrent claims + claim-all never double-grant ---------------------------
    const sent = await h.server.mailboxService.sendMail({
      userId: hero.userId,
      sourceKind: "system",
      sourceRef: "p79:dup-mail",
      title: "Quà kiểm thử trùng lặp",
      body: "Chỉ được nhận một lần.",
      attachments: { gold: 100, items: [{ defId: "pot_hp", qty: 2 }] },
    });
    const goldBeforeMail = h.saveOf(hero.userId).save.player.gold;
    const mailRace = await Promise.allSettled([
      mail.claimMail(sent.mail.id, randomUUID()),
      mail.claimMail(sent.mail.id, randomUUID()),
      mail.claimMail(sent.mail.id, randomUUID()),
      mail.claimAll(randomUUID()),
      mail.claimAll(randomUUID()),
    ]);
    assert.ok(countFulfilled(mailRace) >= 1);
    assert.equal(
      h.saveOf(hero.userId).save.player.gold,
      goldBeforeMail + 100,
      "Concurrent claim + claim-all credit mail gold exactly once"
    );
    await assert.rejects(
      () => mail.claimMail(sent.mail.id, randomUUID()),
      (err: unknown) => err instanceof MailboxApiError && err.status === 409
    );
    const afterClaimAll = await mail.claimAll(randomUUID());
    assert.equal(afterClaimAll.totalClaimedGold, 0, "Second claim-all finds nothing left to grant");

    // --- Events: concurrent task/milestone claims + server-authoritative event window --------
    await h.upsertEvent({
      id: "ev_p79_dup",
      title: "Kiểm Thử Trùng Lặp",
      tasks: [
        {
          id: "task_p79_dup",
          title: "Hạ Một Quái",
          actionKind: "kill_enemies",
          targetCount: 1,
          rewardPoints: 20,
          rewardCurrency: 30,
        },
      ],
      milestones: [{ id: "ms_p79_dup", title: "Mốc Hai Mươi", pointsRequired: 20, rewards: { gold: 25 } }],
      shopItems: [],
    });
    await assert.rejects(
      () => ev.claimTask("ev_p79_dup", "task_p79_dup"),
      (err: unknown) => err instanceof EventApiError && err.status === 409,
      "Tasks cannot be claimed before server-counted progress"
    );
    await h.server.eventService.recordRealAction(hero.userId, "kill_enemies", 1, { source: "p79_test" });
    const taskRace = await Promise.allSettled(
      Array.from({ length: 4 }, () => ev.claimTask("ev_p79_dup", "task_p79_dup"))
    );
    assert.equal(countFulfilled(taskRace), 1, "Concurrent task claims grant exactly once");
    const goldBeforeMs = h.saveOf(hero.userId).save.player.gold;
    const msRace = await Promise.allSettled(
      Array.from({ length: 4 }, () => ev.claimMilestone("ev_p79_dup", "ms_p79_dup"))
    );
    assert.equal(countFulfilled(msRace), 1, "Concurrent milestone claims grant exactly once");
    assert.equal(h.saveOf(hero.userId).save.player.gold, goldBeforeMs + 25);
    const active = (await ev.getActiveEvents()).find((e) => e.id === "ev_p79_dup");
    assert.equal(active?.currencyBalance, 30);
    assert.equal(active?.points, 20);

    // After the server clock passes endsAt, a client claiming an earlier time is still rejected.
    await h.server.eventService.recordRealAction(hero.userId, "kill_enemies", 1, { source: "p79_test" });
    h.nowMs += 7 * HOUR_MS;
    const lateRes = await fetch(`${h.apiBase}/api/events/ev_p79_dup/shop/none/buy`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${hero.token}`,
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
        "x-client-time": new Date(h.nowMs - 7 * HOUR_MS).toISOString(),
      },
      body: JSON.stringify({ quantity: 1, clientNow: new Date(h.nowMs - 7 * HOUR_MS).toISOString() }),
    });
    assert.equal(lateRes.status, 410, "Event window is enforced by the server clock only");
    assert.equal(
      (await ev.getActiveEvents()).some((e) => e.id === "ev_p79_dup"),
      false,
      "Ended events disappear from the active list"
    );
  } finally {
    await h.close();
  }
  results.push("PASS · Phase 7.9 Duplicate-Claim Resistance & Client Clock-Tamper Immunity (Attendance/Mailbox/Events)");
}

// ---------------------------------------------------------------------------
// c) Promise.all races: 1-use gift code & stock=1 event shop offer
// ---------------------------------------------------------------------------
async function testConcurrencyRaces(results: string[]): Promise<void> {
  const h = new LiveOpsHarness("2026-12-12T12:00:00+07:00");
  const racers = Array.from({ length: 5 }, (_, i) => h.addPlayer(`race${i}`, makeSave({ level: 20 })));
  await h.start({ maxUserAttempts: 50, maxKeyAttempts: 500 });
  try {
    await h.server.giftCodeService.createCode({
      code: "P79ONEUSE",
      campaign: "p79",
      rewards: { gold: 999 },
      maxTotalUses: 1,
    });
    const giftRace = await Promise.allSettled(racers.map((acc) => h.giftCodes(acc).redeemCode("P79ONEUSE")));
    assert.equal(countFulfilled(giftRace), 1, "A 1-use gift code is granted exactly once under a 5-way race");
    assert.ok(rejectionStatuses(giftRace).every((s) => s === 409 || s === 410));
    let giftMails = 0;
    for (const acc of racers) {
      giftMails += (await h.mailbox(acc).listMail()).mails.filter((m) => m.sourceKind === "gift_code").length;
    }
    assert.equal(giftMails, 1, "Zero double-grant: only one gift mail exists across all racers");
    const history = await h.server.giftCodeService.getRedemptionHistory({ code: "P79ONEUSE" });
    assert.equal(history.redemptions.length, 1);

    await h.upsertEvent({
      id: "ev_p79_stock",
      title: "Kho Giới Hạn Một Món",
      tasks: [
        {
          id: "task_p79_stock",
          title: "Hạ Một Quái",
          actionKind: "kill_enemies",
          targetCount: 1,
          rewardPoints: 5,
          rewardCurrency: 50,
        },
      ],
      milestones: [],
      shopItems: [
        {
          offerId: "offer_p79_last",
          itemId: "mat_void_prism",
          qty: 1,
          cost: 10,
          purchaseLimitPerUser: 1,
          globalStockLimit: 1,
        },
      ],
    });
    for (const acc of racers) {
      await h.server.eventService.recordRealAction(acc.userId, "kill_enemies", 1, { source: "p79_test" });
      await h.events(acc).claimTask("ev_p79_stock", "task_p79_stock");
    }
    const shopRace = await Promise.allSettled(
      racers.map((acc) => h.events(acc).buyShopOffer("ev_p79_stock", "offer_p79_last", 1))
    );
    assert.equal(countFulfilled(shopRace), 1, "A stock=1 offer sells exactly once under a 5-way race");
    assert.ok(rejectionStatuses(shopRace).every((s) => s === 409));
    let spent = 0;
    let owned = 0;
    for (const acc of racers) {
      const view = (await h.events(acc).getActiveEvents()).find((e) => e.id === "ev_p79_stock");
      spent += 50 - (view?.currencyBalance ?? 50);
      owned += h.saveOf(acc.userId).save.bag.filter((it) => it.defId === "mat_void_prism").length;
      assert.equal(view?.shopItems[0]?.remainingGlobalStock, 0, "Global stock never goes negative");
    }
    assert.equal(spent, 10, "Zero double-spend: only the winner paid");
    assert.equal(owned, 1, "Zero over-stock: exactly one item delivered");
  } finally {
    await h.close();
  }
  results.push("PASS · Phase 7.9 Promise.all Races: 1-Use Gift Code & Stock=1 Event Offer (1 Winner, 0 Double-Grant)");
}

// ---------------------------------------------------------------------------
// d) Gift code lifecycle rejections + 429 Retry-After
// ---------------------------------------------------------------------------
async function testGiftCodeRejections(results: string[]): Promise<void> {
  const h = new LiveOpsHarness("2026-12-12T12:00:00+07:00");
  const first = h.addPlayer("gc_first", makeSave({ level: 40 }));
  const late = h.addPlayer("gc_late", makeSave({ level: 40 }));
  const lowbie = h.addPlayer("gc_low", makeSave({ level: 3 }));
  const fresh = h.addPlayer("gc_fresh", makeSave({ level: 40 }), 1 * DAY_MS);
  const veteran = h.addPlayer("gc_vet", makeSave({ level: 40 }), 30 * DAY_MS);
  const spammer = h.addPlayer("gc_spam", makeSave({ level: 40 }));
  await h.start({ maxUserAttempts: 4, maxKeyAttempts: 500 });
  try {
    const svc = h.server.giftCodeService;
    await svc.createCode({ code: "P79SINGLE", rewards: { gold: 10 }, maxTotalUses: 1 });
    await svc.createCode({
      code: "P79SOON",
      rewards: { gold: 10 },
      maxTotalUses: 10,
      startsAt: new Date(h.nowMs + DAY_MS).toISOString(),
    });
    await svc.createCode({
      code: "P79EXPIRES",
      rewards: { gold: 10 },
      maxTotalUses: 10,
      expiresAt: new Date(h.nowMs + 60_000).toISOString(),
    });
    await svc.createCode({ code: "P79LEVEL30", rewards: { gold: 10 }, maxTotalUses: 10, minLevel: 30 });
    await svc.createCode({ code: "P79VETERAN", rewards: { gold: 10 }, maxTotalUses: 10, minAccountAgeHours: 7 * 24 });

    const expectCode = async (account: TestAccount, code: string, status: number, errorCode: string) => {
      await assert.rejects(
        () => h.giftCodes(account).redeemCode(code),
        (err: unknown) => err instanceof GiftCodeApiError && err.status === status && err.errorCode === errorCode,
        `${code} -> ${errorCode}`
      );
    };

    await h.giftCodes(first).redeemCode("P79SINGLE");
    await expectCode(late, "P79SINGLE", 410, "GIFT_CODE_EXHAUSTED");
    await expectCode(late, "P79SOON", 400, "GIFT_CODE_NOT_STARTED");
    h.nowMs += 2 * 60_000;
    await expectCode(late, "P79EXPIRES", 410, "GIFT_CODE_EXPIRED");
    await expectCode(lowbie, "P79LEVEL30", 403, "GIFT_CODE_LEVEL_TOO_LOW");
    await expectCode(fresh, "P79VETERAN", 403, "GIFT_CODE_ACCOUNT_TOO_YOUNG");
    const vetRes = await h.giftCodes(veteran).redeemCode("P79VETERAN");
    assert.ok(vetRes.mailId, "Accounts older than minAccountAge redeem successfully (profiles.created_at)");

    const spamClient = h.giftCodes(spammer);
    for (let i = 0; i < 4; i++) {
      await assert.rejects(
        () => spamClient.redeemCode(`P79WRONG${i}`),
        (err: unknown) => err instanceof GiftCodeApiError && err.status === 404
      );
    }
    const limited = await fetch(`${h.apiBase}/api/giftcodes/redeem`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${spammer.token}`,
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
      },
      body: JSON.stringify({ code: "P79LEVEL30" }),
    });
    assert.equal(limited.status, 429, "Brute-force attempts are rate-limited");
    const retryHeader = Number(limited.headers.get("retry-after"));
    assert.ok(Number.isInteger(retryHeader) && retryHeader > 0 && retryHeader <= 60, "429 carries Retry-After");
    const limitedBody = (await limited.json()) as { errorCode?: string; retryAfterSeconds?: number };
    assert.equal(limitedBody.errorCode, "GIFT_CODE_RATE_LIMITED");
    assert.equal(limitedBody.retryAfterSeconds, retryHeader);

    const audit = await svc.getRedemptionHistory({ outcome: "rate_limited" });
    assert.ok(audit.auditLogs.some((log) => log.userId === spammer.userId), "Rate-limited attempts are audited");
  } finally {
    await h.close();
  }
  results.push("PASS · Phase 7.9 Gift Code Exhausted/Not-Started/Expired/minLevel/minAccountAge Rejections & 429 Retry-After");
}

// ---------------------------------------------------------------------------
// e) Full-bag safety + partial mailbox claims with WS save_sync version lockstep
// ---------------------------------------------------------------------------
async function testFullBagSafety(results: string[]): Promise<void> {
  const h = new LiveOpsHarness("2026-12-12T12:00:00+07:00");
  const full40 = h.addPlayer(
    "bag40",
    makeSave({
      gold: 300,
      bagCapacity: 40,
      bag: [...fillerBag(39, "f40"), { uid: "f40_pot", defId: "pot_hp", qty: 1, enhanceLevel: 0 }],
    })
  );
  const full80 = h.addPlayer("bag80", makeSave({ gold: 300, bagCapacity: 80, bag: fillerBag(80, "f80") }));
  await h.start({ maxUserAttempts: 50, maxKeyAttempts: 500 });
  try {
    const syncs40 = await h.connectGateway(full40);
    const syncs80 = await h.connectGateway(full80);
    assert.equal(h.saveOf(full40.userId).save.bag.length, 40);
    assert.equal(h.saveOf(full80.userId).save.bag.length, 80);

    // Attendance rewards always route to Mailbox -> nothing lost with a full bag.
    const attClaim = await h.attendance(full40).claimDay({ dayIndex: 1, kind: "daily" });
    assert.ok(attClaim.mailId);
    assert.equal(h.saveOf(full40.userId).save.bag.length, 40, "Attendance never overflows a full bag");

    // Gift code rewards always route to Mailbox.
    await h.server.giftCodeService.createCode({
      code: "P79BAGSAFE",
      rewards: { gold: 200, items: [{ defId: "wpn_meadow_edge", qty: 1 }] },
      maxTotalUses: 10,
    });
    const gift40 = await h.giftCodes(full40).redeemCode("P79BAGSAFE");
    assert.ok(gift40.mailId);
    assert.equal(h.saveOf(full40.userId).save.bag.length, 40);

    // Events: gold lands in the save, non-fitting items spill into Mailbox (40/40 and 80/80).
    await h.upsertEvent({
      id: "ev_p79_bag",
      title: "Lễ Hội Túi Đầy",
      tasks: [
        {
          id: "task_p79_bag",
          title: "Hạ Một Quái",
          actionKind: "kill_enemies",
          targetCount: 1,
          rewardPoints: 10,
          rewardCurrency: 10,
          rewardGold: 40,
          rewardItems: [{ defId: "mat_prism_shard", qty: 3 }],
        },
      ],
      milestones: [],
      shopItems: [],
    });
    for (const acc of [full40, full80]) {
      await h.server.eventService.recordRealAction(acc.userId, "kill_enemies", 1, { source: "p79_test" });
      const goldBefore = h.saveOf(acc.userId).save.player.gold;
      const bagBefore = h.saveOf(acc.userId).save.bag.length;
      const claim = await h.events(acc).claimTask("ev_p79_bag", "task_p79_bag");
      assert.equal(claim.delivery.deliveredVia, "hybrid");
      assert.ok(claim.delivery.mailId, "Event overflow items go to Mailbox");
      assert.deepEqual(claim.delivery.mailboxItems, [{ defId: "mat_prism_shard", qty: 3 }]);
      assert.equal(h.saveOf(acc.userId).save.player.gold, goldBefore + 40);
      assert.equal(h.saveOf(acc.userId).save.bag.length, bagBefore, "Full bag is never exceeded");
    }
    await waitFor(() => syncs80.some((s) => s.reason === "event"));
    assert.equal(syncs80.at(-1)?.version, h.saveOf(full80.userId).version, "80-slot client stays in version lockstep");

    // Partial mailbox claim: gold + mergeable stackables claimed, non-fitting gear kept intact.
    const partialMail = await h.server.mailboxService.sendMail({
      userId: full40.userId,
      sourceKind: "system",
      sourceRef: "p79:partial",
      title: "Quà túi đầy",
      body: "Kiểm thử nhận một phần.",
      attachments: { gold: 100, items: [{ defId: "pot_hp", qty: 5 }, { defId: "wpn_meadow_edge", qty: 1, enhanceLevel: 3 }] },
    });
    const mail40 = h.mailbox(full40);
    const goldBefore = h.saveOf(full40.userId).save.player.gold;
    const partial = await mail40.claimMail(partialMail.mail.id, randomUUID());
    assert.equal(partial.partialClaim, true);
    assert.equal(partial.claimedGold, 100);
    assert.deepEqual(partial.claimedItems.map((it) => [it.defId, it.qty]), [["pot_hp", 5]]);
    assert.deepEqual(partial.remainingItems.map((it) => [it.defId, it.enhanceLevel]), [["wpn_meadow_edge", 3]]);
    assert.equal(h.saveOf(full40.userId).save.player.gold, goldBefore + 100);
    assert.equal(h.saveOf(full40.userId).save.bag.find((it) => it.defId === "pot_hp")?.qty, 6);
    assert.equal(h.saveOf(full40.userId).save.bag.length, 40);
    assert.equal(partial.version, h.saveOf(full40.userId).version);
    const kept = (await mail40.listMail()).mails.find((m) => m.id === partialMail.mail.id);
    assert.ok(kept?.hasUnclaimedRewards && kept.remainingGold === 0);
    assert.deepEqual(kept?.remainingItems.map((it) => it.defId), ["wpn_meadow_edge"], "Non-fitting gear stays safe in Mailbox");

    // Player frees two slots (authoritative server save change) -> second claim succeeds without 409.
    h.mutateSave(full40.userId, (save) => {
      save.bag.splice(0, 2);
    });
    const second = await mail40.claimMail(partialMail.mail.id, randomUUID());
    assert.equal(second.transferred, true);
    assert.equal(second.fullyClaimed, true);
    assert.equal(second.version, h.saveOf(full40.userId).version);
    const meadow = h.saveOf(full40.userId).save.bag.find((it) => it.defId === "wpn_meadow_edge");
    assert.equal(meadow?.enhanceLevel, 3, "Gear keeps its enhance level through the mailbox");

    // Drain remaining mails with claim-all: no 409, client save version follows the server.
    const drained = await mail40.claimAll(randomUUID());
    assert.equal(drained.version, h.saveOf(full40.userId).version);
    assert.ok(h.saveOf(full40.userId).save.bag.length <= 40, "Claim-all never exceeds bag capacity");
    await waitFor(() => syncs40.at(-1)?.version === h.saveOf(full40.userId).version);
    const versions = syncs40.map((s) => s.version);
    assert.deepEqual(versions, [...versions].sort((a, b) => a - b), "WS save_sync versions are strictly ordered");
    assert.equal(new Set(versions).size, versions.length, "No duplicate WS save_sync frames");
  } finally {
    await h.close();
  }
  results.push("PASS · Phase 7.9 Full-Bag 40/80 Safety: Attendance/Events/Gift Code → Mailbox, Partial Claim & WS Version Lockstep");
}

export async function runPhase7LiveOpsTests(results: string[] = []): Promise<string[]> {
  await testDuplicateClaimsAndClockTamper(results);
  await testConcurrencyRaces(results);
  await testGiftCodeRejections(results);
  await testFullBagSafety(results);
  return results;
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => /phase7Tests(\.[cm]?[jt]s)?$/.test(arg));

if (isDirectExecution) {
  runPhase7LiveOpsTests()
    .then((lines) => {
      for (const line of lines) console.log(line);
      console.log(`\nAll ${lines.length} Phase 7.9 LiveOps E2E checks passed.`);
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
