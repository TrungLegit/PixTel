import { randomUUID } from "node:crypto";
import { ITEMS } from "../src/data/items";
import { EQUIP_SLOTS, type EquipSlot } from "../src/data/types";
import {
  MAIL_MAX_MESSAGES,
  MAIL_RETENTION_DAYS,
  ROLE_PERMISSIONS,
  hasAdminPermission,
  type AdminItemCatalogEntry,
  type AdminItemHolder,
  type AdminOverviewResponse,
  type AdminPermission,
  type AdminPlayerDetail,
  type AdminPlayerSummary,
  type AdminSendRewardRequest,
  type AdminSendRewardResponse,
  type MailAttachment,
  type MailboxClaimAllResponse,
  type MailboxClaimResponse,
  type MailboxListResponse,
  type MailboxMessage,
  type MailboxNotificationPayload,
  type StaffRole,
  type SystemEventRecord,
} from "../src/net/mailboxTypes";
import {
  applyMailAttachmentsToSave,
  computeMailboxCounters,
  createStarterSaveForUser,
  hasUnclaimedAttachments,
  isValidMailType,
  resolveMailExpiryIso,
  sanitizeMailText,
  validateMailAttachments,
} from "./mailboxService";
import {
  PlayerDataError,
  type DeliverMailInput,
  type PlayerDataRepository,
  type PlayerProfileSummary,
} from "./playerDataRepository";
import { GAME_SERVERS } from "./serverConfig";

export interface OnlineGatewayInfo {
  userId: string;
  username: string;
  serverId: string;
  mapId: string;
  instanceId: string;
}

export interface ServerRuntimeBridge {
  readonly startedAt: number;
  readonly version: string;
  getOnlineGatewayUsers(): OnlineGatewayInfo[];
  getActiveCoopRoomCount(): number;
  getWsConnectionCount(): number;
  notifyUserMail(userId: string, notification: MailboxNotificationPayload): boolean;
  kickOnlineUser(userId: string, reason: string): number;
  applyLiveMute(userId: string, expiresAt: number): void;
}

export interface AdminActor {
  userId: string | null;
  username: string;
  role: StaffRole;
  ip: string | null;
  providerUserId?: number;
}

/**
 * Per-user async mutex to serialize concurrent reward claims and prevent race conditions
 * even before hitting the database transaction lock.
 */
class UserOperationLock {
  private readonly queues = new Map<string, Promise<unknown>>();

  async run<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(userId) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((res) => {
      release = res;
    });
    const chained = prev.then(() => gate);
    this.queues.set(userId, chained);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.queues.get(userId) === chained) {
        this.queues.delete(userId);
      }
    }
  }
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, { startedAt: number; count: number }>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
    private readonly maxKeys = 5_000
  ) {}

  consume(key: string, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
    if (this.buckets.size > this.maxKeys) {
      for (const [k, b] of this.buckets) {
        if (now - b.startedAt >= this.windowMs) this.buckets.delete(k);
      }
      if (this.buckets.size > this.maxKeys) {
        const overflow = this.buckets.size - Math.floor(this.maxKeys * 0.8);
        let removed = 0;
        for (const k of this.buckets.keys()) {
          this.buckets.delete(k);
          removed += 1;
          if (removed >= overflow) break;
        }
      }
    }
    const existing = this.buckets.get(key);
    const bucket = !existing || now - existing.startedAt >= this.windowMs
      ? { startedAt: now, count: 0 }
      : existing;
    if (bucket.count >= this.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((this.windowMs - (now - bucket.startedAt)) / 1000));
      return { allowed: false, retryAfterSec };
    }
    bucket.count += 1;
    this.buckets.set(key, bucket);
    return { allowed: true, retryAfterSec: 0 };
  }
}

function parseBootstrapIds(envValue: string | undefined): Set<string> {
  return new Set(
    (envValue ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

/**
 * Coordinates server-authoritative Mailbox & Reward Delivery, Admin RBAC,
 * Player Management, Item Management, Audit Logging, and System Monitoring.
 */
export class GameManagementService {
  private readonly userLock = new UserOperationLock();
  private readonly bootstrapAdmins: Set<string>;
  private readonly bootstrapModerators: Set<string>;
  private readonly memoryEvents: SystemEventRecord[] = [];

  constructor(
    private readonly repository: PlayerDataRepository,
    private readonly runtime: ServerRuntimeBridge,
    options?: { bootstrapAdminIds?: string[]; bootstrapModeratorIds?: string[] }
  ) {
    this.bootstrapAdmins = new Set(
      options?.bootstrapAdminIds ?? Array.from(parseBootstrapIds(process.env.ADMIN_USER_IDS))
    );
    this.bootstrapModerators = new Set(
      options?.bootstrapModeratorIds ?? Array.from(parseBootstrapIds(process.env.MODERATOR_USER_IDS))
    );
  }

  async resolveStaffRole(userId: string): Promise<StaffRole> {
    const dbRole = (await this.repository.getUserRole?.(userId)) ?? "player";
    if (dbRole === "super_admin") return "super_admin";
    if (this.bootstrapAdmins.has(userId) || dbRole === "admin") return "admin";
    if (this.bootstrapModerators.has(userId) || dbRole === "moderator") return "moderator";
    return "player";
  }

  async assertPermission(
    userId: string,
    username: string,
    permission: AdminPermission
  ): Promise<{ userId: string; username: string; role: StaffRole }> {
    const role = await this.resolveStaffRole(userId);
    if (!hasAdminPermission(role, permission)) {
      await this.recordSystemEvent({
        severity: "warn",
        category: "auth",
        message: `Từ chối truy cập quản trị (${permission}) cho ${username} (role=${role}).`,
        userId,
        metadata: { permission, role },
      });
      throw new PlayerDataError("Bạn không có quyền thực hiện thao tác quản trị này.", 403);
    }
    return { userId, username, role };
  }

  async recordSystemEvent(input: {
    severity: SystemEventRecord["severity"];
    category: SystemEventRecord["category"];
    message: string;
    userId?: string | null;
    username?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    const event: SystemEventRecord = {
      id: randomUUID(),
      severity: input.severity,
      category: input.category,
      message: input.message.slice(0, 500),
      userId: input.userId ?? null,
      username: input.username ?? null,
      metadata: input.metadata ?? {},
      createdAt: new Date().toISOString(),
    };
    this.memoryEvents.unshift(event);
    if (this.memoryEvents.length > 200) this.memoryEvents.length = 200;
    try {
      await this.repository.recordSystemEvent?.({
        severity: event.severity,
        category: event.category,
        message: event.message,
        userId: event.userId,
        metadata: event.metadata,
      });
    } catch {
      // Never crash request pipeline if telemetry write fails
    }
  }

  // ==========================================================================
  // Phase A: Mailbox & Reward Delivery (also reusable by Event / Gift Code / Trade)
  // ==========================================================================

  private ensureMailboxRepo() {
    if (
      !this.repository.listMailbox ||
      !this.repository.getMailById ||
      !this.repository.deliverMail ||
      !this.repository.markMailRead ||
      !this.repository.deleteMail ||
      !this.repository.deleteReadClaimedMails ||
      !this.repository.claimMailTransaction
    ) {
      throw new PlayerDataError("Hệ thống Hòm Thư chưa được cấu hình kho dữ liệu.", 503);
    }
  }

  /**
   * Reusable server-authoritative mail delivery entry point.
   * Can be invoked by Admin Dashboard, System rewards, or Khoa's Event / Gift Code / Daily Check-in / Trade modules.
   */
  async deliverMailToPlayer(params: {
    recipientUserId: string;
    senderUserId?: string | null;
    senderName: string;
    mailType: DeliverMailInput["mailType"];
    subject: string;
    body: string;
    attachments?: unknown;
    sourceType: string;
    sourceRef?: string | null;
    expiresInDays?: number;
  }): Promise<{ mail: MailboxMessage; duplicate: boolean; notifiedOnline: boolean }> {
    this.ensureMailboxRepo();
    const subject = sanitizeMailText(params.subject, 120);
    const body = sanitizeMailText(params.body, 2000);
    const senderName = sanitizeMailText(params.senderName, 64) || "Hệ Thống";
    if (!subject || !body) {
      throw new PlayerDataError("Tiêu đề và nội dung thư không được để trống.", 400);
    }
    if (!isValidMailType(params.mailType)) {
      throw new PlayerDataError("Loại thư không hợp lệ.", 400);
    }
    const validated = validateMailAttachments(params.attachments ?? []);
    if (!validated.ok) {
      throw new PlayerDataError(validated.error, 400);
    }
    const expiresAt = resolveMailExpiryIso(params.expiresInDays);
    const { mail, duplicate } = await this.repository.deliverMail!({
      recipientUserId: params.recipientUserId,
      senderUserId: params.senderUserId ?? null,
      senderName,
      mailType: params.mailType,
      subject,
      body,
      attachments: validated.attachments,
      sourceType: sanitizeMailText(params.sourceType, 48) || "system",
      sourceRef: params.sourceRef ? sanitizeMailText(params.sourceRef, 128) : null,
      expiresAt,
    });

    let notifiedOnline = false;
    if (!duplicate) {
      const currentMails = await this.repository.listMailbox!(params.recipientUserId, MAIL_MAX_MESSAGES);
      const counters = computeMailboxCounters(currentMails);
      notifiedOnline = this.runtime.notifyUserMail(params.recipientUserId, {
        unreadCount: counters.unreadCount,
        unclaimedCount: counters.unclaimedCount,
        latestMail: {
          id: mail.id,
          subject: mail.subject,
          mailType: mail.mailType,
          senderName: mail.senderName,
          hasAttachments: mail.attachments.length > 0,
        },
      });
    }
    return { mail, duplicate, notifiedOnline };
  }

  async getPlayerMailbox(userId: string): Promise<MailboxListResponse> {
    this.ensureMailboxRepo();
    const [messages, history] = await Promise.all([
      this.repository.listMailbox!(userId, MAIL_MAX_MESSAGES),
      this.repository.listMailboxClaimLogs?.(userId, 50) ?? Promise.resolve([]),
    ]);
    const counters = computeMailboxCounters(messages);
    return {
      messages,
      unreadCount: counters.unreadCount,
      unclaimedCount: counters.unclaimedCount,
      maxMessages: MAIL_MAX_MESSAGES,
      retentionDays: MAIL_RETENTION_DAYS,
      history,
    };
  }

  async markPlayerMailRead(userId: string, mailId: string): Promise<MailboxMessage> {
    this.ensureMailboxRepo();
    const updated = await this.repository.markMailRead!(userId, mailId);
    if (!updated) throw new PlayerDataError("Không tìm thấy thư hoặc bạn không có quyền sở hữu.", 404);
    return updated;
  }

  async deletePlayerMail(userId: string, mailId: string): Promise<void> {
    this.ensureMailboxRepo();
    const deleted = await this.repository.deleteMail!(userId, mailId);
    if (!deleted) throw new PlayerDataError("Không tìm thấy thư hoặc bạn không có quyền sở hữu.", 404);
  }

  async deletePlayerReadClaimedMails(userId: string): Promise<number> {
    this.ensureMailboxRepo();
    return this.repository.deleteReadClaimedMails!(userId);
  }

  async claimPlayerMail(
    userId: string,
    username: string,
    mailId: string,
    idempotencyKey: string,
    onlyAttachmentIds?: string[]
  ): Promise<MailboxClaimResponse> {
    this.ensureMailboxRepo();
    return this.userLock.run(userId, async () => {
      // Check existing claim log for replay before re-computing save diff
      const priorLogs = (await this.repository.listMailboxClaimLogs?.(userId, 50)) ?? [];
      const prior = priorLogs.find((l) => l.idempotencyKey === idempotencyKey);
      if (prior && prior.mailId !== mailId) {
        throw new PlayerDataError("Idempotency-Key đã được sử dụng cho thư khác.", 409);
      }

      const mail = await this.repository.getMailById!(userId, mailId);
      if (!mail) {
        throw new PlayerDataError("Không tìm thấy thư hoặc bạn không có quyền sở hữu.", 404);
      }
      if (Date.parse(mail.expiresAt) <= Date.now()) {
        throw new PlayerDataError("Thư đã hết hạn nhận thưởng.", 410);
      }

      // If replaying an already-committed idempotency key, delegate directly to repo TX so it returns cached response
      const saveRecord = await this.repository.getSave(userId, 1);
      const baseSave = saveRecord?.save ?? createStarterSaveForUser(username);
      const expectedVersion = saveRecord?.version ?? 0;

      if (prior) {
        return this.repository.claimMailTransaction!({
          userId,
          mailId,
          idempotencyKey,
          newSave: baseSave,
          expectedSaveVersion: expectedVersion,
          updatedAttachments: mail.attachments,
          claimedAttachments: prior.claimedAttachments,
          remainingAttachments: prior.remainingAttachments,
          status: prior.status,
          markFullyClaimed: Boolean(mail.claimedAt),
        });
      }

      if (!hasUnclaimedAttachments(mail)) {
        throw new PlayerDataError("Thư này không còn phần thưởng chưa nhận.", 409);
      }

      const applied = applyMailAttachmentsToSave(baseSave, mail.attachments, onlyAttachmentIds);
      if (applied.claimedAttachments.length === 0) {
        throw new PlayerDataError(
          "Túi đồ đã đầy! Hãy dọn bớt ô trống hoặc cất đồ vào Rương Cá Nhân rồi nhận lại — vật phẩm trong thư vẫn được giữ nguyên an toàn.",
          409
        );
      }

      const result = await this.repository.claimMailTransaction!({
        userId,
        mailId,
        idempotencyKey,
        newSave: applied.nextSave,
        expectedSaveVersion: expectedVersion,
        updatedAttachments: applied.updatedAttachments,
        claimedAttachments: applied.claimedAttachments,
        remainingAttachments: applied.remainingAttachments,
        status: applied.status,
        markFullyClaimed: applied.fullyClaimed,
      });

      if (!result.replayed) {
        await this.recordClaimItemAuditLogs(userId, mail, applied.goldDelta, applied.itemDeltas);
      }
      return result;
    });
  }

  async claimAllPlayerMails(
    userId: string,
    username: string,
    batchIdempotencyKey: string
  ): Promise<MailboxClaimAllResponse> {
    this.ensureMailboxRepo();
    return this.userLock.run(userId, async () => {
      const mails = await this.repository.listMailbox!(userId, MAIL_MAX_MESSAGES);
      const claimable = mails.filter((m) => hasUnclaimedAttachments(m));

      const claimedMailIds: string[] = [];
      const partialMailIds: string[] = [];
      const skippedMailIds: string[] = [];
      const claimedAttachments: MailAttachment[] = [];
      let remainingAttachmentsCount = 0;
      let inventoryFull = false;
      let latestSave: MailboxClaimAllResponse["save"] = null;
      let latestVersion = 0;
      let latestUpdatedAt: string | null = null;

      for (let idx = 0; idx < claimable.length; idx++) {
        const mail = claimable[idx];
        const saveRecord = await this.repository.getSave(userId, 1);
        const baseSave = saveRecord?.save ?? createStarterSaveForUser(username);
        const expectedVersion = saveRecord?.version ?? 0;

        const applied = applyMailAttachmentsToSave(baseSave, mail.attachments);
        if (applied.claimedAttachments.length === 0) {
          skippedMailIds.push(mail.id);
          remainingAttachmentsCount += applied.remainingAttachments.length;
          inventoryFull = true;
          continue;
        }

        // Deterministic per-mail sub-key derived cleanly so batch retries are idempotent
        const subKey = deriveDeterministicUuid(batchIdempotencyKey, mail.id);
        const res = await this.repository.claimMailTransaction!({
          userId,
          mailId: mail.id,
          idempotencyKey: subKey,
          newSave: applied.nextSave,
          expectedSaveVersion: expectedVersion,
          updatedAttachments: applied.updatedAttachments,
          claimedAttachments: applied.claimedAttachments,
          remainingAttachments: applied.remainingAttachments,
          status: applied.status,
          markFullyClaimed: applied.fullyClaimed,
        });

        latestSave = res.save;
        latestVersion = res.version;
        latestUpdatedAt = res.updatedAt;
        claimedAttachments.push(...res.claimedAttachments);
        if (res.status === "partial_inventory_full") {
          partialMailIds.push(mail.id);
          remainingAttachmentsCount += res.remainingAttachments.length;
          inventoryFull = true;
        } else {
          claimedMailIds.push(mail.id);
        }
        if (!res.replayed) {
          await this.recordClaimItemAuditLogs(userId, mail, applied.goldDelta, applied.itemDeltas);
        }
      }

      const refreshed = await this.repository.listMailbox!(userId, MAIL_MAX_MESSAGES);
      const counters = computeMailboxCounters(refreshed);
      return {
        claimedMailIds,
        partialMailIds,
        skippedMailIds,
        claimedAttachments,
        remainingAttachmentsCount,
        inventoryFull,
        save: latestSave,
        version: latestVersion,
        updatedAt: latestUpdatedAt,
        messages: refreshed,
        unreadCount: counters.unreadCount,
        unclaimedCount: counters.unclaimedCount,
      };
    });
  }

  private async recordClaimItemAuditLogs(
    userId: string,
    mail: MailboxMessage,
    goldDelta: number,
    itemDeltas: { itemId: string; qtyDelta: number }[]
  ) {
    if (goldDelta > 0) {
      await this.repository.recordItemAuditLog?.({
        targetUserId: userId,
        actorUserId: userId,
        action: "mailbox_claim_currency",
        itemId: null,
        qtyDelta: 0,
        goldDelta,
        source: `mailbox:${mail.mailType}`,
        metadata: { mailId: mail.id, subject: mail.subject, sourceType: mail.sourceType },
      });
    }
    for (const delta of itemDeltas) {
      await this.repository.recordItemAuditLog?.({
        targetUserId: userId,
        actorUserId: userId,
        action: "mailbox_claim_item",
        itemId: delta.itemId,
        qtyDelta: delta.qtyDelta,
        goldDelta: 0,
        source: `mailbox:${mail.mailType}`,
        metadata: { mailId: mail.id, subject: mail.subject, sourceType: mail.sourceType },
      });
    }
  }

  // ==========================================================================
  // Phase B: Admin Dashboard Services (RBAC-Protected + Audited)
  // ==========================================================================

  private buildPlayerSummary(
    profile: PlayerProfileSummary,
    onlineMap: Map<string, OnlineGatewayInfo>
  ): AdminPlayerSummary {
    const online = onlineMap.get(profile.userId);
    const save = profile.save;
    return {
      userId: profile.userId,
      username: profile.username,
      role: this.bootstrapAdmins.has(profile.userId)
        ? "admin"
        : this.bootstrapModerators.has(profile.userId) && profile.role === "player"
          ? "moderator"
          : profile.role,
      createdAt: profile.createdAt,
      online: Boolean(online),
      serverId: online?.serverId ?? null,
      mapId: online?.mapId ?? save?.mapId ?? null,
      classId: save?.classId ?? null,
      level: save?.player.level ?? 1,
      gold: save?.player.gold ?? 0,
      bagCount: save?.bag.length ?? 0,
      bagCapacity: save?.bagCapacity ?? 40,
      saveVersion: profile.saveVersion,
      lastSavedAt: profile.lastSavedAt,
      banned: Boolean(profile.ban),
      banReason: profile.ban?.reason ?? null,
      banExpiresAt: profile.ban?.expiresAt ?? null,
      mutedUntil: profile.mutedUntil,
    };
  }

  async getAdminOverview(): Promise<AdminOverviewResponse> {
    const onlineUsers = this.runtime.getOnlineGatewayUsers();
    const [profiles, openReports, recentMails, auditLogs, dbEvents, dbPing] = await Promise.all([
      this.repository.listAllPlayerProfiles?.() ?? Promise.resolve([]),
      this.repository.countOpenReports?.() ?? Promise.resolve(0),
      this.repository.listRecentMailDeliveries?.(200) ?? Promise.resolve([]),
      this.repository.listAdminAuditLogs?.({ limit: 25 }) ?? Promise.resolve([]),
      this.repository.listSystemEvents?.({ limit: 80 }) ?? Promise.resolve([]),
      this.repository.pingDatabase?.() ?? Promise.resolve({ ok: false, latencyMs: 0 }),
    ]);

    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const mailsDelivered24h = recentMails.filter((m) => Date.parse(m.createdAt) >= dayAgo).length;
    const mailsClaimed24h = recentMails.filter((m) => m.claimedAt && Date.parse(m.claimedAt) >= dayAgo).length;

    const mergedEvents = mergeSystemEvents(dbEvents, this.memoryEvents);
    const recentErrors = mergedEvents.filter((e) => e.category === "system_error" || e.severity === "error" || e.severity === "critical").slice(0, 20);
    const suspiciousAlerts = mergedEvents.filter((e) => e.category === "suspicious_activity").slice(0, 20);
    const systemErrors24h = mergedEvents.filter(
      (e) => (e.category === "system_error" || e.severity === "error") && Date.parse(e.createdAt) >= dayAgo
    ).length;
    const suspiciousEvents24h = mergedEvents.filter(
      (e) => e.category === "suspicious_activity" && Date.parse(e.createdAt) >= dayAgo
    ).length;

    const mem = process.memoryUsage();
    const shards = GAME_SERVERS.map((server) => {
      const count = onlineUsers.filter((u) => u.serverId === server.id).length;
      return {
        id: server.id,
        name: server.name,
        onlinePlayers: count,
        capacity: server.capacity,
        status: server.maintenance
          ? "maintenance"
          : count >= server.capacity
            ? "full"
            : count >= server.capacity * 0.75
              ? "busy"
              : "available",
      };
    });

    return {
      timestamp: new Date().toISOString(),
      kpis: {
        totalPlayers: profiles.length,
        onlinePlayers: onlineUsers.length,
        activeCoopRooms: this.runtime.getActiveCoopRoomCount(),
        activeBans: profiles.filter((p) => Boolean(p.ban)).length,
        openReports,
        mailsDelivered24h,
        mailsClaimed24h,
        systemErrors24h,
        suspiciousEvents24h,
      },
      serviceHealth: {
        status: dbPing.ok ? "ok" : "degraded",
        version: this.runtime.version,
        uptimeSec: Math.floor((Date.now() - this.runtime.startedAt) / 1000),
        databaseStatus: this.repository.pingDatabase ? (dbPing.ok ? "ok" : "degraded") : "unconfigured",
        databaseLatencyMs: dbPing.latencyMs,
        memoryRssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
        memoryHeapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
        memoryHeapTotalMb: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10,
        wsConnections: this.runtime.getWsConnectionCount(),
      },
      shards,
      recentActivity: auditLogs.slice(0, 15),
      recentErrors,
      suspiciousAlerts,
    };
  }

  async listAdminPlayers(params: {
    query?: string;
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ players: AdminPlayerSummary[]; total: number }> {
    const profiles = (await this.repository.listAllPlayerProfiles?.(params.query)) ?? [];
    const onlineMap = new Map(this.runtime.getOnlineGatewayUsers().map((u) => [u.userId, u]));
    let summaries = profiles.map((p) => this.buildPlayerSummary(p, onlineMap));
    if (params.status === "online") summaries = summaries.filter((p) => p.online);
    else if (params.status === "offline") summaries = summaries.filter((p) => !p.online);
    else if (params.status === "banned") summaries = summaries.filter((p) => p.banned);

    const total = summaries.length;
    const offset = Math.max(0, params.offset ?? 0);
    const limit = Math.min(200, Math.max(1, params.limit ?? 50));
    return {
      players: summaries.slice(offset, offset + limit),
      total,
    };
  }

  async getAdminPlayerDetail(targetUserId: string): Promise<AdminPlayerDetail> {
    const profiles = (await this.repository.listAllPlayerProfiles?.()) ?? [];
    const profile = profiles.find((p) => p.userId === targetUserId);
    if (!profile) throw new PlayerDataError("Không tìm thấy người chơi.", 404);
    const onlineMap = new Map(this.runtime.getOnlineGatewayUsers().map((u) => [u.userId, u]));
    const summary = this.buildPlayerSummary(profile, onlineMap);
    const [recentMails, itemHistory] = await Promise.all([
      this.repository.listMailbox?.(targetUserId, 30) ?? Promise.resolve([]),
      this.repository.listItemAuditLogs?.({ userId: targetUserId, limit: 40 }) ?? Promise.resolve([]),
    ]);
    return {
      ...summary,
      save: profile.save,
      ban: profile.ban,
      recentMails,
      itemHistory,
    };
  }

  async banPlayer(
    actor: AdminActor,
    targetUserId: string,
    reason: string,
    durationHours: number | null
  ) {
    if (actor.userId && targetUserId === actor.userId) {
      throw new PlayerDataError("Không thể tự khóa tài khoản của chính mình.", 400);
    }
    const cleanReason = sanitizeMailText(reason, 500);
    if (cleanReason.length < 3) {
      throw new PlayerDataError("Lý do khóa tài khoản phải dài ít nhất 3 ký tự.", 400);
    }
    const isPermanent = durationHours === null;
    if (isPermanent && !hasAdminPermission(actor.role, "players:ban_permanent")) {
      throw new PlayerDataError("Chỉ Admin mới có quyền khóa vĩnh viễn. Moderator chỉ khóa tối đa 168 giờ (7 ngày).", 403);
    }
    if (!isPermanent) {
      if (typeof durationHours !== "number" || !Number.isFinite(durationHours) || durationHours < 1) {
        throw new PlayerDataError("Thời hạn khóa phải lớn hơn hoặc bằng 1 giờ.", 400);
      }
      if (actor.role === "moderator" && durationHours > 168) {
        throw new PlayerDataError("Moderator chỉ được khóa tối đa 168 giờ (7 ngày).", 403);
      }
    }
    const targetRole = await this.resolveStaffRole(targetUserId);
    if (targetRole === "super_admin") {
      throw new PlayerDataError("Không thể khóa tài khoản Super Admin.", 403);
    }
    if (targetRole === "admin" && actor.role !== "admin" && actor.role !== "super_admin") {
      throw new PlayerDataError("Không thể khóa tài khoản có quyền cao hơn.", 403);
    }
    const expiresAt = isPermanent ? null : new Date(Date.now() + durationHours! * 3600_000).toISOString();
    const ban = await this.repository.setPlayerBan!(targetUserId, actor.userId, cleanReason, expiresAt);
    const kicked = this.runtime.kickOnlineUser(targetUserId, `Tài khoản đã bị khóa: ${cleanReason}`);
    await this.repository.recordAdminAuditLog?.({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: isPermanent ? "ban_player_permanent" : "ban_player_temporary",
      targetType: "player",
      targetId: targetUserId,
      details: {
        reason: cleanReason,
        durationHours,
        expiresAt,
        kickedSessions: kicked,
        ...(actor.providerUserId ? { actorProviderUserId: actor.providerUserId } : {}),
      },
      ipAddress: actor.ip,
    });
    return { ban, kickedSessions: kicked };
  }

  async unbanPlayer(
    actor: AdminActor,
    targetUserId: string
  ) {
    await this.repository.unbanPlayer!(targetUserId);
    await this.repository.recordAdminAuditLog?.({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: "unban_player",
      targetType: "player",
      targetId: targetUserId,
      details: actor.providerUserId ? { actorProviderUserId: actor.providerUserId } : {},
      ipAddress: actor.ip,
    });
    return { unbanned: true, userId: targetUserId };
  }

  async mutePlayer(
    actor: AdminActor,
    targetUserId: string,
    durationSeconds: number,
    reason: string
  ) {
    const username = await this.repository.getUsername(targetUserId);
    if (!username) throw new PlayerDataError("Không tìm thấy người chơi.", 404);
    const cleanReason = sanitizeMailText(reason, 240);
    if (
      !Number.isInteger(durationSeconds) ||
      durationSeconds < 30 ||
      durationSeconds > 7 * 24 * 60 * 60 ||
      !cleanReason
    ) {
      throw new PlayerDataError("Thời hạn mute (30 giây–7 ngày) hoặc lý do không hợp lệ.", 400);
    }
    const expiresAt = Date.now() + durationSeconds * 1_000;
    await this.repository.setChatMute!(username, expiresAt, cleanReason);
    this.runtime.applyLiveMute(targetUserId, expiresAt);
    await this.repository.recordAdminAuditLog?.({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: "mute_player",
      targetType: "player",
      targetId: targetUserId,
      details: {
        username,
        durationSeconds,
        expiresAt,
        reason: cleanReason,
        ...(actor.providerUserId ? { actorProviderUserId: actor.providerUserId } : {}),
      },
      ipAddress: actor.ip,
    });
    return { userId: targetUserId, username, expiresAt, reason: cleanReason };
  }

  async updatePlayerRole(
    actor: AdminActor,
    targetUserId: string,
    nextRole: StaffRole
  ) {
    if (nextRole === "super_admin") {
      throw new PlayerDataError(
        "Quyền super_admin chỉ được cấp qua danh sách whitelist OAuth User ID đã xác minh.",
        400
      );
    }
    if (!["player", "moderator", "admin"].includes(nextRole)) {
      throw new PlayerDataError("Vai trò không hợp lệ.", 400);
    }
    if (actor.userId && targetUserId === actor.userId && nextRole !== "admin") {
      throw new PlayerDataError("Không thể tự hạ quyền Admin của chính mình.", 400);
    }
    const previousRole = await this.resolveStaffRole(targetUserId);
    if (previousRole === "super_admin") {
      throw new PlayerDataError("Không thể thay đổi vai trò của tài khoản Super Admin.", 403);
    }
    const updated = await this.repository.setUserRole!(targetUserId, nextRole, actor.userId);
    await this.repository.recordAdminAuditLog?.({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: "change_role",
      targetType: "player",
      targetId: targetUserId,
      details: {
        previousRole,
        nextRole: updated,
        ...(actor.providerUserId ? { actorProviderUserId: actor.providerUserId } : {}),
      },
      ipAddress: actor.ip,
    });
    return { userId: targetUserId, role: updated };
  }

  async listAdminItems(params: { query?: string; category?: string; rarity?: string }): Promise<AdminItemCatalogEntry[]> {
    const [overrides, profiles] = await Promise.all([
      this.repository.listItemOverrides?.() ?? Promise.resolve([]),
      this.repository.listAllPlayerProfiles?.() ?? Promise.resolve([]),
    ]);
    const overrideMap = new Map(overrides.map((o) => [o.itemId, o]));
    const holderSets = new Map<string, Set<string>>();
    const qtyCounts = new Map<string, number>();

    const countItem = (itemId: string, userId: string, qty: number) => {
      let set = holderSets.get(itemId);
      if (!set) {
        set = new Set();
        holderSets.set(itemId, set);
      }
      set.add(userId);
      qtyCounts.set(itemId, (qtyCounts.get(itemId) ?? 0) + qty);
    };

    for (const p of profiles) {
      const save = p.save;
      if (!save) continue;
      for (const slot of EQUIP_SLOTS) {
        const eq = save.equipment[slot as EquipSlot];
        if (eq) countItem(eq.defId, p.userId, 1);
      }
      for (const item of save.bag) countItem(item.defId, p.userId, item.qty);
      for (const item of save.stash ?? []) countItem(item.defId, p.userId, item.qty);
    }

    const q = (params.query ?? "").trim().toLowerCase();
    const out: AdminItemCatalogEntry[] = [];
    for (const def of Object.values(ITEMS)) {
      if (params.category && params.category !== "all" && def.category !== params.category) continue;
      if (params.rarity && params.rarity !== "all" && def.rarity !== params.rarity) continue;
      if (q && !def.id.toLowerCase().includes(q) && !def.name.toLowerCase().includes(q)) continue;
      const ov = overrideMap.get(def.id);
      out.push({
        id: def.id,
        name: def.name,
        category: def.category,
        rarity: def.rarity,
        slot: def.slot ?? null,
        requiredClass: def.requiredClass ?? "all",
        sellPrice: ov?.sellPrice ?? def.sellPrice,
        buyPrice: ov?.buyPrice ?? def.buyPrice ?? null,
        dropOnly: Boolean(def.dropOnly),
        isHidden: Boolean(def.isHidden),
        enabled: ov?.enabled ?? true,
        tradable: ov?.tradable ?? !def.isHidden,
        notes: ov?.notes ?? "",
        totalHolders: holderSets.get(def.id)?.size ?? 0,
        totalQuantity: qtyCounts.get(def.id) ?? 0,
      });
    }
    return out;
  }

  async getAdminItemHolders(itemId: string): Promise<{
    item: AdminItemCatalogEntry;
    holders: AdminItemHolder[];
    history: Awaited<ReturnType<NonNullable<PlayerDataRepository["listItemAuditLogs"]>>>;
  }> {
    if (!ITEMS[itemId]) throw new PlayerDataError("Không tìm thấy vật phẩm trong catalog.", 404);
    const [catalog, profiles, history] = await Promise.all([
      this.listAdminItems({ query: itemId }),
      this.repository.listAllPlayerProfiles?.() ?? Promise.resolve([]),
      this.repository.listItemAuditLogs?.({ itemId, limit: 50 }) ?? Promise.resolve([]),
    ]);
    const item = catalog.find((c) => c.id === itemId)!;
    const onlineSet = new Set(this.runtime.getOnlineGatewayUsers().map((u) => u.userId));
    const holders: AdminItemHolder[] = [];
    for (const p of profiles) {
      const save = p.save;
      if (!save) continue;
      for (const slot of EQUIP_SLOTS) {
        const eq = save.equipment[slot as EquipSlot];
        if (eq && eq.defId === itemId) {
          holders.push({
            userId: p.userId,
            username: p.username,
            online: onlineSet.has(p.userId),
            location: "equipped",
            qty: 1,
            enhanceLevel: eq.enhanceLevel,
            infusedElement: eq.infusedElement,
          });
        }
      }
      for (const b of save.bag) {
        if (b.defId === itemId) {
          holders.push({
            userId: p.userId,
            username: p.username,
            online: onlineSet.has(p.userId),
            location: "bag",
            qty: b.qty,
            enhanceLevel: b.enhanceLevel,
            infusedElement: b.infusedElement,
          });
        }
      }
      for (const s of save.stash ?? []) {
        if (s.defId === itemId) {
          holders.push({
            userId: p.userId,
            username: p.username,
            online: onlineSet.has(p.userId),
            location: "stash",
            qty: s.qty,
            enhanceLevel: s.enhanceLevel,
            infusedElement: s.infusedElement,
          });
        }
      }
    }
    return { item, holders, history };
  }

  async updateAdminItemOverride(
    actor: AdminActor,
    itemId: string,
    patch: { enabled?: boolean; buyPrice?: number | null; sellPrice?: number | null; tradable?: boolean; notes?: string }
  ) {
    if (!ITEMS[itemId]) throw new PlayerDataError("Không tìm thấy vật phẩm trong catalog.", 404);
    const cleanedPatch: {
      enabled?: boolean;
      buyPrice?: number | null;
      sellPrice?: number | null;
      tradable?: boolean;
      notes?: string;
    } = {};
    if (typeof patch.enabled === "boolean") cleanedPatch.enabled = patch.enabled;
    if (typeof patch.tradable === "boolean") cleanedPatch.tradable = patch.tradable;
    if (patch.buyPrice === null || (typeof patch.buyPrice === "number" && Number.isInteger(patch.buyPrice) && patch.buyPrice >= 0)) {
      cleanedPatch.buyPrice = patch.buyPrice;
    }
    if (patch.sellPrice === null || (typeof patch.sellPrice === "number" && Number.isInteger(patch.sellPrice) && patch.sellPrice >= 0)) {
      cleanedPatch.sellPrice = patch.sellPrice;
    }
    if (typeof patch.notes === "string") cleanedPatch.notes = sanitizeMailText(patch.notes, 500);

    const updated = await this.repository.upsertItemOverride!(itemId, cleanedPatch, actor.userId);
    await this.repository.recordAdminAuditLog?.({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: "update_item_override",
      targetType: "item",
      targetId: itemId,
      details: {
        ...cleanedPatch,
        ...(actor.providerUserId ? { actorProviderUserId: actor.providerUserId } : {}),
      },
      ipAddress: actor.ip,
    });
    return updated;
  }

  async sendAdminRewards(
    actor: AdminActor,
    request: AdminSendRewardRequest,
    idempotencyKey?: string
  ): Promise<AdminSendRewardResponse> {
    this.ensureMailboxRepo();
    const subject = sanitizeMailText(request.subject, 120);
    const body = sanitizeMailText(request.body, 2000);
    if (!subject || !body) {
      throw new PlayerDataError("Tiêu đề và nội dung thư quà tặng không được để trống.", 400);
    }
    const mailType = request.mailType && isValidMailType(request.mailType) ? request.mailType : "admin";
    const validated = validateMailAttachments(request.attachments ?? []);
    if (!validated.ok) throw new PlayerDataError(validated.error, 400);

    const targetIds = new Set<string>();
    if (request.targetMode === "online") {
      for (const u of this.runtime.getOnlineGatewayUsers()) targetIds.add(u.userId);
    } else if (request.targetMode === "all") {
      const profiles = (await this.repository.listAllPlayerProfiles?.()) ?? [];
      for (const p of profiles) targetIds.add(p.userId);
    } else if (request.targetMode === "single" || request.targetMode === "group") {
      for (const id of request.targetUserIds ?? []) {
        if (typeof id === "string" && id.trim()) targetIds.add(id.trim());
      }
      for (const uname of request.targetUsernames ?? []) {
        if (typeof uname !== "string" || !uname.trim()) continue;
        const found = await this.repository.findUserIdByUsername?.(uname.trim());
        if (!found) {
          throw new PlayerDataError(`Không tìm thấy người chơi "${uname.trim()}".`, 404);
        }
        targetIds.add(found.userId);
      }
    } else {
      throw new PlayerDataError("Chế độ chọn người nhận không hợp lệ.", 400);
    }

    if (targetIds.size === 0) {
      throw new PlayerDataError("Không có người nhận hợp lệ nào để gửi quà.", 400);
    }
    if (targetIds.size > 500) {
      throw new PlayerDataError("Mỗi đợt gửi quà tối đa 500 người nhận.", 400);
    }

    const batchId = idempotencyKey || randomUUID();
    const mails: MailboxMessage[] = [];
    let deliveredCount = 0;
    let skippedCount = 0;
    let notifiedOnlineCount = 0;

    for (const recipientUserId of targetIds) {
      const res = await this.deliverMailToPlayer({
        recipientUserId,
        senderUserId: actor.userId,
        senderName: `GM ${actor.username}`,
        mailType,
        subject,
        body,
        attachments: validated.attachments,
        sourceType: "admin_dispatch",
        sourceRef: batchId,
        expiresInDays: request.expiresInDays,
      });
      mails.push(res.mail);
      if (res.duplicate) skippedCount += 1;
      else deliveredCount += 1;
      if (res.notifiedOnline) notifiedOnlineCount += 1;
    }

    await this.repository.recordAdminAuditLog?.({
      actorUserId: actor.userId,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: "send_mailbox_reward",
      targetType: "mailbox_batch",
      targetId: batchId,
      details: {
        targetMode: request.targetMode,
        recipientCount: targetIds.size,
        deliveredCount,
        skippedCount,
        mailType,
        subject,
        attachments: validated.attachments,
        ...(actor.providerUserId ? { actorProviderUserId: actor.providerUserId } : {}),
      },
      ipAddress: actor.ip,
    });

    return {
      batchId,
      recipientCount: targetIds.size,
      deliveredCount,
      skippedCount,
      notifiedOnlineCount,
      mails,
    };
  }

  getPermissionsForRole(role: StaffRole) {
    return ROLE_PERMISSIONS[role];
  }
}

function mergeSystemEvents(
  dbEvents: readonly SystemEventRecord[],
  memEvents: readonly SystemEventRecord[]
): SystemEventRecord[] {
  const byKey = new Map<string, SystemEventRecord>();
  for (const e of [...dbEvents, ...memEvents]) {
    const key = `${e.category}:${e.message}:${e.createdAt.slice(0, 19)}`;
    if (!byKey.has(key)) byKey.set(key, e);
  }
  return Array.from(byKey.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function deriveDeterministicUuid(seedUuid: string, salt: string): string {
  // Deterministic valid RFC-4122 v4-formatted UUID from batch idempotency key + mail ID
  const bytes = new Uint8Array(16);
  const input = `${seedUuid}:${salt}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  for (let i = 0; i < 16; i++) {
    h1 = Math.imul(h1 ^ (i + 17), 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (h1 >>> 8), 0x85ebca6b) >>> 0;
    bytes[i] = ((h1 ^ h2) >>> ((i % 4) * 8)) & 0xff;
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
