import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import WebSocket from "ws";
import { ITEMS, createItemInstance } from "../src/data/items";
import { MAP_CATALOG } from "../src/data/maps";
import type { MapId } from "../src/data/types";
import { BGM_STORAGE_KEY, BGM_TRACKS, BgmSequencer } from "../src/audio/bgmSequencer";
import { sfx } from "../src/audio/chiptuneSynth";
import { PerfMonitor } from "../src/systems/perfMonitor";
import { startCoopServer } from "../server/coopServer";
import { InMemoryPlayerDataRepository } from "../server/inMemoryRepository";
import { SlidingWindowRateLimiter } from "../server/adminService";
import { createStarterSaveForUser } from "../server/mailboxService";
import { WS_PROTOCOL_VERSION, type WsServerToClientMsg } from "../src/net/protocol";
import type {
  AdminAuditLogEntry,
  AdminItemCatalogEntry,
  AdminMeResponse,
  AdminOverviewResponse,
  AdminPlayerDetail,
  AdminSendRewardResponse,
  MailboxClaimAllResponse,
  MailboxClaimResponse,
  MailboxListResponse,
  MailboxNotificationPayload,
  SystemEventRecord,
} from "../src/net/mailboxTypes";

async function jsonReq<T>(
  baseUrl: string,
  path: string,
  opts: {
    method?: string;
    token?: string;
    origin?: string;
    idempotencyKey?: string;
    body?: unknown;
  } = {}
): Promise<{ status: number; headers: Headers; data: T }> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.origin) headers.Origin = opts.origin;
  if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = (await res.json().catch(() => null)) as T;
  return { status: res.status, headers: res.headers, data };
}

function connectWs(url: string, origin: string): Promise<{
  ws: WebSocket;
  messages: WsServerToClientMsg[];
  waitFor: (pred: (m: WsServerToClientMsg) => boolean, timeoutMs?: number) => Promise<WsServerToClientMsg>;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers: { Origin: origin } });
    const messages: WsServerToClientMsg[] = [];
    const waiters: { pred: (m: WsServerToClientMsg) => boolean; resolve: (m: WsServerToClientMsg) => void }[] = [];

    ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString("utf8")) as WsServerToClientMsg;
      messages.push(msg);
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].pred(msg)) {
          const w = waiters.splice(i, 1)[0];
          w.resolve(msg);
        }
      }
    });
    ws.once("open", () => {
      resolve({
        ws,
        messages,
        waitFor: (pred, timeoutMs = 4_000) => {
          const existing = messages.find(pred);
          if (existing) return Promise.resolve(existing);
          return new Promise((res, rej) => {
            const timer = setTimeout(() => rej(new Error("Timed out waiting for WS message")), timeoutMs);
            waiters.push({
              pred,
              resolve: (m) => {
                clearTimeout(timer);
                res(m);
              },
            });
          });
        },
      });
    });
    ws.once("error", reject);
  });
}

export async function runMailboxAdminAndQaTests(
  makeGameForPerf: () => { step: (dt: number) => void; spawner: { enemies: unknown[] }; projectiles: unknown[] }
) {
  const ORIGIN = "https://game.example";
  const ADMIN_TOKEN = "pixtel-test-token-admin-0001";
  const MOD_TOKEN = "pixtel-test-token-mod-000002";
  const ALICE_TOKEN = "pixtel-test-token-alice-0003";
  const BOB_TOKEN = "pixtel-test-token-bob-000004";
  const MAINT_TOKEN = "pixtel-maintenance-secret-token-32bytes";

  const repo = new InMemoryPlayerDataRepository();
  const aliceSave = createStarterSaveForUser("AliceHero");
  aliceSave.bag = Array.from({ length: 39 }, (_, i) => ({
    uid: `fill_wpn_${i}`,
    defId: "wpn_starter",
    qty: 1,
    enhanceLevel: 0,
  }));
  aliceSave.bagCapacity = 40;
  aliceSave.player.gold = 100;

  const bobSave = createStarterSaveForUser("BobRanger");
  bobSave.equipment.weapon = createItemInstance("wpn_starter", 1, 3);

  repo.seedUser("00000000-0000-4000-8000-000000000001", "GrandAdmin", "admin", createStarterSaveForUser("GrandAdmin"));
  repo.seedUser("00000000-0000-4000-8000-000000000002", "ChiefMod", "moderator", createStarterSaveForUser("ChiefMod"));
  repo.seedUser("00000000-0000-4000-8000-000000000003", "AliceHero", "player", aliceSave);
  repo.seedUser("00000000-0000-4000-8000-000000000004", "BobRanger", "player", bobSave);

  const tokens = new Map<string, string>([
    [ADMIN_TOKEN, "00000000-0000-4000-8000-000000000001"],
    [MOD_TOKEN, "00000000-0000-4000-8000-000000000002"],
    [ALICE_TOKEN, "00000000-0000-4000-8000-000000000003"],
    [BOB_TOKEN, "00000000-0000-4000-8000-000000000004"],
  ]);

  const srv = await startCoopServer(0, "127.0.0.1", {
    repository: repo,
    accountVerifier: { async getUserId(tok) { return tokens.get(tok) ?? null; } },
    allowedOrigins: [ORIGIN],
    maintenanceToken: MAINT_TOKEN,
  });

  const baseUrl = `http://127.0.0.1:${srv.port}`;
  const wsUrl = `ws://127.0.0.1:${srv.port}`;

  try {
    // =========================================================================
    // SUITE A: MAILBOX & REWARD DELIVERY
    // =========================================================================
    const aliceWs = await connectWs(wsUrl, ORIGIN);
    aliceWs.ws.send(JSON.stringify({
      op: "gateway_join",
      protocolVersion: WS_PROTOCOL_VERSION,
      accessToken: ALICE_TOKEN,
      serverId: "aethel-1",
      mapId: "town",
    }));
    await aliceWs.waitFor((m) => m.op === "gateway_ready");

    // 1. Deliver mail via Admin API & verify live WS push notification + sourceRef deduplication
    const sendBatchKey = randomUUID();
    const sendRes = await jsonReq<AdminSendRewardResponse>(baseUrl, "/api/admin/rewards/send", {
      method: "POST",
      token: ADMIN_TOKEN,
      origin: ORIGIN,
      idempotencyKey: sendBatchKey,
      body: {
        targetMode: "single",
        targetUsernames: ["AliceHero"],
        mailType: "reward",
        subject: "Quà Tân Thủ Đầy Túi",
        body: "Chúc mừng Alice! Nhận 500G và 2 thanh kiếm.",
        expiresInDays: 14,
        attachments: [
          { kind: "currency", currency: "gold", amount: 500 },
          { kind: "item", defId: "wpn_starter", qty: 1, enhanceLevel: 2 },
          { kind: "item", defId: "wpn_starter", qty: 1, enhanceLevel: 4 },
        ],
      },
    });
    assert.equal(sendRes.status, 201, "Admin reward dispatch should succeed");
    assert.equal(sendRes.data.deliveredCount, 1);
    assert.equal(sendRes.data.notifiedOnlineCount, 1);
    const rewardMailId = sendRes.data.mails[0].id;

    // Duplicate dispatch with same batch idempotency key should NOT duplicate mail
    const dupSend = await jsonReq<AdminSendRewardResponse>(baseUrl, "/api/admin/rewards/send", {
      method: "POST",
      token: ADMIN_TOKEN,
      origin: ORIGIN,
      idempotencyKey: sendBatchKey,
      body: {
        targetMode: "single",
        targetUsernames: ["AliceHero"],
        mailType: "reward",
        subject: "Quà Tân Thủ Đầy Túi",
        body: "Duplicate test",
        attachments: [{ kind: "currency", currency: "gold", amount: 500 }],
      },
    });
    assert.equal(dupSend.data.skippedCount, 1, "Idempotent sourceRef prevents duplicate mail delivery");

    // Verify Alice received live WS mail push notification
    const notifyMsg = await aliceWs.waitFor((m) => m.op === "gateway_mail_notify") as {
      op: "gateway_mail_notify";
      notification: MailboxNotificationPayload;
    };
    assert.equal(notifyMsg.notification.unreadCount, 1);
    assert.equal(notifyMsg.notification.unclaimedCount, 1);
    assert.equal(notifyMsg.notification.latestMail?.id, rewardMailId);

    // 2. Ownership check: Bob cannot read/claim/delete Alice's mail
    const bobRead = await jsonReq(baseUrl, `/api/mailbox/${rewardMailId}/read`, {
      method: "POST",
      token: BOB_TOKEN,
      origin: ORIGIN,
    });
    assert.equal(bobRead.status, 404, "Bob cannot read Alice's mail");
    const bobClaim = await jsonReq(baseUrl, `/api/mailbox/${rewardMailId}/claim`, {
      method: "POST",
      token: BOB_TOKEN,
      origin: ORIGIN,
      idempotencyKey: randomUUID(),
    });
    assert.equal(bobClaim.status, 404, "Bob cannot claim Alice's mail");

    // 3. Cannot delete mail with unclaimed rewards
    const earlyDel = await jsonReq(baseUrl, `/api/mailbox/${rewardMailId}`, {
      method: "DELETE",
      token: ALICE_TOKEN,
      origin: ORIGIN,
    });
    assert.equal(earlyDel.status, 409, "Cannot delete mail with unclaimed rewards");

    // 4. Full-Inventory Protection (Alice has 39/40 bag slots):
    //    500G + 1st weapon (+2) fit; 2nd weapon (+4) must remain untouched in mail!
    const partialKey = randomUUID();
    const partialRes = await jsonReq<MailboxClaimResponse>(baseUrl, `/api/mailbox/${rewardMailId}/claim`, {
      method: "POST",
      token: ALICE_TOKEN,
      origin: ORIGIN,
      idempotencyKey: partialKey,
    });
    assert.equal(partialRes.status, 200);
    assert.equal(partialRes.data.status, "partial_inventory_full", "Should report partial claim on full bag");
    assert.equal(partialRes.data.claimedAttachments.length, 2, "Gold + 1 weapon claimed");
    assert.equal(partialRes.data.remainingAttachments.length, 1, "2nd weapon safely retained in mail");
    assert.equal(partialRes.data.save.player.gold, 600, "Gold updated atomically from 100 -> 600");
    assert.equal(partialRes.data.save.bag.length, 40, "Bag filled safely to 40/40 without overflow");
    assert.equal(partialRes.data.mail.claimedAt, null, "Partially claimed mail stays open");

    // Replay same Idempotency-Key -> returns cached result, NO double gold!
    const replayRes = await jsonReq<MailboxClaimResponse>(baseUrl, `/api/mailbox/${rewardMailId}/claim`, {
      method: "POST",
      token: ALICE_TOKEN,
      origin: ORIGIN,
      idempotencyKey: partialKey,
    });
    assert.equal(replayRes.status, 200);
    assert.equal(replayRes.data.replayed, true, "Replayed claim must be detected");
    const aliceAfterReplay = await repo.getSave("00000000-0000-4000-8000-000000000003", 1);
    assert.equal(aliceAfterReplay?.save.player.gold, 600, "Replaying idempotency key never duplicates gold");

    // Free 2 bag slots on Alice's save, then claim remaining +4 weapon
    aliceAfterReplay!.save.bag.splice(0, 2);
    await repo.putSave(
      "00000000-0000-4000-8000-000000000003",
      1,
      aliceAfterReplay!.save,
      aliceAfterReplay!.version,
      randomUUID()
    );
    const finishClaim = await jsonReq<MailboxClaimResponse>(baseUrl, `/api/mailbox/${rewardMailId}/claim`, {
      method: "POST",
      token: ALICE_TOKEN,
      origin: ORIGIN,
      idempotencyKey: randomUUID(),
    });
    assert.equal(finishClaim.status, 200);
    assert.equal(finishClaim.data.status, "claimed");
    assert.equal(finishClaim.data.claimedAttachments.length, 1);
    assert.equal(finishClaim.data.remainingAttachments.length, 0);
    assert.ok(finishClaim.data.mail.claimedAt, "Mail is now marked fully claimed");
    assert.ok(
      finishClaim.data.save.bag.some((b) => b.defId === "wpn_starter" && b.enhanceLevel === 4),
      "Retained +4 weapon delivered with zero loss!"
    );

    // 5. Concurrent Race Condition Test: 5 simultaneous claims with DIFFERENT keys on one mail!
    const raceDeliver = await srv.management!.deliverMailToPlayer({
      recipientUserId: "00000000-0000-4000-8000-000000000004",
      senderName: "Event Engine",
      mailType: "event",
      subject: "Thưởng Đua Top",
      body: "1000G cho Bob",
      attachments: [{ kind: "currency", currency: "gold", amount: 1000 }],
      sourceType: "event",
      sourceRef: "evt_race_test_1",
    });
    const bobGoldBefore = (await repo.getSave("00000000-0000-4000-8000-000000000004", 1))!.save.player.gold;
    const raceResults = await Promise.all(
      Array.from({ length: 5 }, () =>
        jsonReq<MailboxClaimResponse>(baseUrl, `/api/mailbox/${raceDeliver.mail.id}/claim`, {
          method: "POST",
          token: BOB_TOKEN,
          origin: ORIGIN,
          idempotencyKey: randomUUID(),
        })
      )
    );
    const successCount = raceResults.filter((r) => r.status === 200).length;
    const conflictCount = raceResults.filter((r) => r.status === 409).length;
    assert.equal(successCount, 1, "Exactly ONE concurrent claim must succeed");
    assert.equal(conflictCount, 4, "Remaining 4 concurrent claims must be rejected with 409");
    const bobGoldAfter = (await repo.getSave("00000000-0000-4000-8000-000000000004", 1))!.save.player.gold;
    assert.equal(bobGoldAfter - bobGoldBefore, 1000, "Zero duplication under 5x concurrent claim race");

    // 6. Claim All & Expired Mail Enforcement & Delete Read
    await srv.management!.deliverMailToPlayer({
      recipientUserId: "00000000-0000-4000-8000-000000000004",
      senderName: "Gift Code",
      mailType: "gift_code",
      subject: "Mã Quà PIXTEL2026",
      body: "Quà tặng Gift Code",
      attachments: [
        { kind: "currency", currency: "gold", amount: 250 },
        { kind: "currency", currency: "prism_shards", amount: 5 },
      ],
      sourceType: "gift_code",
      sourceRef: "PIXTEL2026",
    });
    const expiredMail = await repo.deliverMail({
      recipientUserId: "00000000-0000-4000-8000-000000000004",
      senderName: "Old Event",
      mailType: "system",
      subject: "Thư Hết Hạn",
      body: "Đã quá hạn",
      attachments: [{ attachmentId: "exp_1", kind: "currency", currency: "gold", amount: 999 }],
      sourceType: "system",
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });
    const expClaim = await jsonReq(baseUrl, `/api/mailbox/${expiredMail.mail.id}/claim`, {
      method: "POST",
      token: BOB_TOKEN,
      origin: ORIGIN,
      idempotencyKey: randomUUID(),
    });
    assert.equal(expClaim.status, 410, "Expired mail must reject claiming with 410 Gone");

    const claimAllRes = await jsonReq<MailboxClaimAllResponse>(baseUrl, "/api/mailbox/claim-all", {
      method: "POST",
      token: BOB_TOKEN,
      origin: ORIGIN,
      idempotencyKey: randomUUID(),
    });
    assert.equal(claimAllRes.status, 200);
    assert.equal(claimAllRes.data.claimedMailIds.length, 1);
    assert.equal(claimAllRes.data.unclaimedCount, 0);

    const bobMailbox = await jsonReq<MailboxListResponse>(baseUrl, "/api/mailbox", {
      token: BOB_TOKEN,
      origin: ORIGIN,
    });
    assert.equal(bobMailbox.status, 200);
    assert.ok(bobMailbox.data.history.length >= 2, "Reward claim history must be persisted");

    const delRead = await jsonReq<{ deletedCount: number }>(baseUrl, "/api/mailbox/delete-read", {
      method: "POST",
      token: BOB_TOKEN,
      origin: ORIGIN,
    });
    assert.equal(delRead.status, 200);
    assert.ok(delRead.data.deletedCount >= 2, "Delete read/claimed removes already-claimed mails");

    console.log("  ✓ PASS · Phase A: Mailbox, Full-Inventory Retention, Idempotency, 5x Race Safety & WS Push");

    // =========================================================================
    // SUITE B: ADMIN DASHBOARD RBAC, BAN KICK, ITEM MANAGEMENT, ANOMALIES & AUDIT
    // =========================================================================
    // 1. Strict RBAC: Player blocked from all admin endpoints
    const playerMeAdmin = await jsonReq(baseUrl, "/api/admin/me", { token: ALICE_TOKEN, origin: ORIGIN });
    assert.equal(playerMeAdmin.status, 403, "Normal player cannot access /api/admin/me");
    const playerSend = await jsonReq(baseUrl, "/api/admin/rewards/send", {
      method: "POST",
      token: ALICE_TOKEN,
      origin: ORIGIN,
      body: { targetMode: "online", subject: "Hack", body: "Hack", attachments: [] },
    });
    assert.equal(playerSend.status, 403, "Normal player cannot send admin rewards");

    // 2. Moderator permissions vs Admin-only permissions
    const modMe = await jsonReq<AdminMeResponse>(baseUrl, "/api/admin/me", { token: MOD_TOKEN, origin: ORIGIN });
    assert.equal(modMe.status, 200);
    assert.equal(modMe.data.role, "moderator");

    const modPermBan = await jsonReq(baseUrl, "/api/admin/players/00000000-0000-4000-8000-000000000003/ban", {
      method: "POST",
      token: MOD_TOKEN,
      origin: ORIGIN,
      body: { reason: "Permanent attempt", durationHours: null },
    });
    assert.equal(modPermBan.status, 403, "Moderator cannot issue permanent bans");

    const modReward = await jsonReq(baseUrl, "/api/admin/rewards/send", {
      method: "POST",
      token: MOD_TOKEN,
      origin: ORIGIN,
      body: { targetMode: "online", subject: "Mod Gift", body: "No", attachments: [] },
    });
    assert.equal(modReward.status, 403, "Moderator cannot send admin rewards");

    const modItemEdit = await jsonReq(baseUrl, "/api/admin/items/wpn_starter", {
      method: "PATCH",
      token: MOD_TOKEN,
      origin: ORIGIN,
      body: { sellPrice: 999 },
    });
    assert.equal(modItemEdit.status, 403, "Moderator cannot edit item catalog overrides");

    // Moderator CAN temp-ban an online player and kick their Gateway session live!
    const kickPromise = aliceWs.waitFor((m) => m.op === "gateway_kicked");
    const modTempBan = await jsonReq<{ kickedSessions: number }>(
      baseUrl,
      "/api/admin/players/00000000-0000-4000-8000-000000000003/ban",
      {
        method: "POST",
        token: MOD_TOKEN,
        origin: ORIGIN,
        body: { reason: "Spam chat testing", durationHours: 24 },
      }
    );
    assert.equal(modTempBan.status, 200);
    assert.equal(modTempBan.data.kickedSessions, 1, "Banning an online player kicks their active Gateway WS");
    await kickPromise;

    // Banned player blocked on REST APIs
    const bannedMe = await jsonReq<{ banned?: boolean }>(baseUrl, "/api/me", {
      token: ALICE_TOKEN,
      origin: ORIGIN,
    });
    assert.equal(bannedMe.status, 403);
    assert.equal(bannedMe.data.banned, true);

    // Unban restores access
    const unbanRes = await jsonReq(baseUrl, "/api/admin/players/00000000-0000-4000-8000-000000000003/unban", {
      method: "POST",
      token: MOD_TOKEN,
      origin: ORIGIN,
    });
    assert.equal(unbanRes.status, 200);
    const unbannedMe = await jsonReq<{ username: string }>(baseUrl, "/api/me", {
      token: ALICE_TOKEN,
      origin: ORIGIN,
    });
    assert.equal(unbannedMe.status, 200);
    assert.equal(unbannedMe.data.username, "AliceHero");

    // 3. Player Detail Inspector & Item Management Holders/Overrides
    const bobDetail = await jsonReq<AdminPlayerDetail>(
      baseUrl,
      "/api/admin/players/00000000-0000-4000-8000-000000000004",
      { token: ADMIN_TOKEN, origin: ORIGIN }
    );
    assert.equal(bobDetail.status, 200);
    assert.equal(bobDetail.data.username, "BobRanger");
    assert.ok(bobDetail.data.itemHistory.length >= 2, "Player detail exposes item mutation history");

    const itemsRes = await jsonReq<{ items: AdminItemCatalogEntry[] }>(
      baseUrl,
      "/api/admin/items?q=wpn_starter",
      { token: ADMIN_TOKEN, origin: ORIGIN }
    );
    assert.equal(itemsRes.status, 200);
    const knightSword = itemsRes.data.items.find((i) => i.id === "wpn_starter");
    assert.ok(knightSword && knightSword.totalHolders >= 2, "Catalog accurately counts item holders across players");

    const holdersRes = await jsonReq<{ holders: { username: string; location: string }[] }>(
      baseUrl,
      "/api/admin/items/wpn_starter/holders",
      { token: ADMIN_TOKEN, origin: ORIGIN }
    );
    assert.equal(holdersRes.status, 200);
    assert.ok(holdersRes.data.holders.some((h) => h.username === "BobRanger" && h.location === "equipped"));

    const patchItem = await jsonReq(baseUrl, "/api/admin/items/wpn_starter", {
      method: "PATCH",
      token: ADMIN_TOKEN,
      origin: ORIGIN,
      body: { sellPrice: 42, tradable: true, notes: "QA verified" },
    });
    assert.equal(patchItem.status, 200);

    // 4. Anomaly Detection + Overview + Audit Logs
    const bobLatest = (await repo.getSave("00000000-0000-4000-8000-000000000004", 1))!;
    const tampered = structuredClone(bobLatest.save);
    tampered.player.gold += 300_000;
    const anomalySaveRes = await jsonReq(baseUrl, "/api/save?slot=1", {
      method: "PUT",
      token: BOB_TOKEN,
      origin: ORIGIN,
      idempotencyKey: randomUUID(),
      body: { save: tampered, expectedVersion: bobLatest.version },
    });
    assert.equal(anomalySaveRes.status, 200);

    const overview = await jsonReq<AdminOverviewResponse>(baseUrl, "/api/admin/overview", {
      token: ADMIN_TOKEN,
      origin: ORIGIN,
    });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.kpis.totalPlayers, 4);
    assert.ok(overview.data.suspiciousAlerts.length >= 1, "Massive gold jump must trigger suspicious activity alert");
    assert.equal(overview.data.serviceHealth.databaseStatus, "ok");

    const auditRes = await jsonReq<{ logs: AdminAuditLogEntry[] }>(baseUrl, "/api/admin/audit-logs", {
      token: ADMIN_TOKEN,
      origin: ORIGIN,
    });
    assert.equal(auditRes.status, 200);
    const actions = new Set(auditRes.data.logs.map((l) => l.action));
    assert.ok(actions.has("send_mailbox_reward"), "Reward send recorded in audit log");
    assert.ok(actions.has("ban_player_temporary"), "Ban recorded in audit log");
    assert.ok(actions.has("unban_player"), "Unban recorded in audit log");
    assert.ok(actions.has("update_item_override"), "Item override recorded in audit log");

    // Security headers check
    assert.equal(overview.headers.get("x-content-type-options"), "nosniff");
    assert.equal(overview.headers.get("x-frame-options"), "DENY");
    assert.equal(overview.headers.get("referrer-policy"), "no-referrer");

    // Admin self-demotion safeguard
    const selfDemote = await jsonReq(baseUrl, "/api/admin/players/00000000-0000-4000-8000-000000000001/role", {
      method: "POST",
      token: ADMIN_TOKEN,
      origin: ORIGIN,
      body: { role: "player" },
    });
    assert.equal(selfDemote.status, 400, "Admin cannot self-demote");

    const anomaliesRes = await jsonReq<{ events: SystemEventRecord[] }>(
      baseUrl,
      "/api/admin/monitoring/anomalies?category=suspicious_activity",
      { token: ADMIN_TOKEN, origin: ORIGIN }
    );
    assert.equal(anomaliesRes.status, 200);
    assert.ok(anomaliesRes.data.events.length >= 1);

    console.log("  ✓ PASS · Phase B: Admin RBAC, Live Ban Kick, Item Tracking, Save Anomalies & Audit Logs");

    // =========================================================================
    // SUITE C: PERFORMANCE BENCHMARK, PER-MAP BGM, RATE LIMITER & AUDIO QA
    // =========================================================================
    // 1. Real headless 300-frame simulation benchmark
    const game = makeGameForPerf();
    const perf = new PerfMonitor(300);
    for (let i = 0; i < 300; i++) {
      const t0 = performance.now();
      game.step(1 / 60);
      perf.recordFrameMs(Math.max(0.05, performance.now() - t0));
    }
    const snap = perf.getSnapshot({
      enemies: game.spawner.enemies.length,
      projectiles: game.projectiles.length,
    });
    assert.equal(snap.sampleCount, 300);
    assert.ok(snap.avgFrameMs < 16.67, `Simulation avg frame time (${snap.avgFrameMs}ms) must stay under 16.67ms budget`);

    // 2. Per-Map BGM Coverage (all 9 MapIds + Boss) & volume persistence
    const mapIds = Object.keys(MAP_CATALOG) as MapId[];
    for (const mapId of mapIds) {
      assert.ok(BGM_TRACKS[mapId], `Missing BGM track for map ${mapId}`);
      assert.ok(BGM_TRACKS[mapId].leadNotes.length >= 16);
    }
    assert.ok(BGM_TRACKS.boss, "Missing Boss BGM track");

    const bgmMem = new Map<string, string>();
    const testBgm = new BgmSequencer({
      getItem: (k) => bgmMem.get(k) ?? null,
      setItem: (k, v) => { bgmMem.set(k, v); },
    });
    testBgm.setVolume(0.65);
    assert.equal(testBgm.getVolume(), 0.65);
    assert.ok(bgmMem.get(BGM_STORAGE_KEY)?.includes("0.65"), "BGM volume persists cleanly");
    testBgm.toggleMute();
    assert.equal(testBgm.isMuted(), true);
    testBgm.stop();

    // Reward & Mail SFX cues execute cleanly
    sfx.playMailNotify();
    sfx.playRewardClaim();

    // 3. Sliding-Window Rate Limiter verification
    const limiter = new SlidingWindowRateLimiter(3, 60_000);
    assert.equal(limiter.consume("u1", 1000).allowed, true);
    assert.equal(limiter.consume("u1", 1001).allowed, true);
    assert.equal(limiter.consume("u1", 1002).allowed, true);
    const blocked = limiter.consume("u1", 1003);
    assert.equal(blocked.allowed, false, "4th request in window must be rate-limited");
    assert.ok(blocked.retryAfterSec >= 1);
    assert.equal(limiter.consume("u1", 62_000).allowed, true, "Window resets cleanly after expiry");

    // 4. Canonical ITEMS integrity for Mailbox rewards
    assert.ok(ITEMS.mat_prism_shard, "Prism shard item exists for currency conversion");

    console.log(
      `  ✓ PASS · Phase C: 300-Frame Perf Benchmark (avg ${snap.avgFrameMs}ms, p95 ${snap.p95FrameMs}ms), 10 BGM Tracks & Rate Limiter`
    );
  } finally {
    await srv.close();
  }
}
