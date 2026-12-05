import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import type { LootSourceKind, MapId, SaveDataV2 } from "../src/data/types";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import {
  MAIL_MAX_MESSAGES,
  type AdminAuditLogEntry,
  type AdminSessionInfo,
  type ItemAuditLogEntry,
  type ItemCatalogOverride,
  type MailboxClaimLogEntry,
  type MailboxClaimResponse,
  type MailboxMessage,
  type PlayerBanRecord,
  type StaffRole,
  type SystemEventRecord,
} from "../src/net/mailboxTypes";
import {
  PlayerDataError,
  type AdminAuditInput,
  type ClaimMailTxInput,
  type CommitLootRollInput,
  type DeliverMailInput,
  type ItemAuditInput,
  type LootRollResult,
  type PlayerDataRepository,
  type PlayerLootPityState,
  type PlayerProfileSummary,
  type PlayerSaveRecord,
  type PlayerSocialData,
  type PublicLeaderboardPlayerEntry,
  type SocialContact,
  type SystemEventInput,
} from "./playerDataRepository";

interface StoredMail extends MailboxMessage {
  deletedAt: string | null;
}

/**
 * Transactional in-memory repository implementing all `PlayerDataRepository` capabilities
 * with parity to Supabase PostgreSQL RPC semantics. Intended for automated integration tests
 * and standalone local development (`npm run server` without cloud credentials).
 */
export class InMemoryPlayerDataRepository implements PlayerDataRepository {
  readonly profiles = new Map<string, { username: string; createdAt: string }>();
  readonly credentials = new Map<string, { email: string; saltHex: string; hashHex: string }>();
  readonly authTokens = new Map<string, { userId: string; expiresAtMs: number }>();
  readonly saves = new Map<string, PlayerSaveRecord>();
  readonly saveIdempotency = new Map<string, { slot: number; saveJson: string; response: PlayerSaveRecord }>();
  readonly roles = new Map<string, StaffRole>();
  readonly bans = new Map<string, PlayerBanRecord>();
  readonly mutes = new Map<string, { expiresAt: number; reason: string }>();
  readonly relationships = new Map<string, Set<string>>();
  readonly chatReports: { reporterId: string; reportedUserId: string; reason: string; status: "open" | "reviewed" }[] = [];
  readonly mails = new Map<string, StoredMail>();
  readonly claimLogs: (MailboxClaimLogEntry & { response: MailboxClaimResponse })[] = [];
  readonly itemOverrides = new Map<string, ItemCatalogOverride>();
  readonly itemAuditLogs: ItemAuditLogEntry[] = [];
  readonly adminAuditLogs: AdminAuditLogEntry[] = [];
  readonly systemEvents: SystemEventRecord[] = [];
  readonly lootStates = new Map<string, PlayerLootPityState>();
  readonly lootIdempotency = new Map<string, { requestHash: string; result: LootRollResult }>();
  readonly lootLogs: Array<{
    rollId: string;
    userId: string;
    mapId: MapId;
    sourceKind: LootSourceKind;
    sourceId: string;
  }> = [];

  seedUser(userId: string, username: string, role: StaffRole = "player", save?: SaveDataV2) {
    this.profiles.set(userId, { username, createdAt: new Date().toISOString() });
    this.roles.set(userId, role);
    if (save) {
      const cleaned = sanitizeSaveData(save);
      if (cleaned) {
        this.saves.set(`${userId}:1`, {
          save: cleaned,
          version: 1,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  }

  async getUserId(accessToken: string): Promise<string | null> {
    const rec = this.authTokens.get(accessToken);
    if (!rec) return null;
    if (rec.expiresAtMs <= Date.now()) {
      this.authTokens.delete(accessToken);
      return null;
    }
    return rec.userId;
  }

  private issueLocalSession(userId: string, username: string, email: string) {
    const expiresIn = 12 * 3600;
    const expiresAt = Math.floor(Date.now() / 1000) + expiresIn;
    const accessToken = `pxloc_${randomBytes(24).toString("base64url")}`;
    const refreshToken = `pxref_${randomBytes(24).toString("base64url")}`;
    this.authTokens.set(accessToken, { userId, expiresAtMs: expiresAt * 1000 });
    return {
      session: {
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: expiresIn,
        expires_at: expiresAt,
        token_type: "bearer",
        user: {
          id: userId,
          email,
          user_metadata: { username },
        },
      },
      userId,
      username,
    };
  }

  async registerAccount(email: string, username: string, password: string) {
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim();
    if (!(await this.isUsernameAvailable(cleanUsername))) {
      throw new PlayerDataError("Tên người chơi này đã có người sử dụng. Vui lòng chọn tên khác.", 409);
    }
    for (const cred of this.credentials.values()) {
      if (cred.email === cleanEmail) {
        throw new PlayerDataError("Email này đã được đăng ký. Hãy đăng nhập hoặc đặt lại mật khẩu.", 409);
      }
    }
    const userId = randomUUID();
    const salt = randomBytes(16);
    const hash = scryptSync(password, salt, 64);
    this.seedUser(userId, cleanUsername, "player");
    this.credentials.set(userId, {
      email: cleanEmail,
      saltHex: salt.toString("hex"),
      hashHex: hash.toString("hex"),
    });
    return this.issueLocalSession(userId, cleanUsername, cleanEmail);
  }

  async signInWithUsernameOrEmail(identifier: string, password: string) {
    const clean = identifier.trim();
    const cleanLower = clean.toLowerCase();
    let matchedUserId: string | null = null;
    let matchedUsername = "";
    if (clean.includes("@")) {
      for (const [uid, cred] of this.credentials.entries()) {
        if (cred.email === cleanLower) {
          matchedUserId = uid;
          matchedUsername = this.profiles.get(uid)?.username ?? "";
          break;
        }
      }
    } else {
      const found = await this.findUserIdByUsername(clean);
      if (found) {
        matchedUserId = found.userId;
        matchedUsername = found.username;
      }
    }
    if (!matchedUserId || !matchedUsername) return null;
    const cred = this.credentials.get(matchedUserId);
    if (!cred) return null;
    const expected = Buffer.from(cred.hashHex, "hex");
    const actual = scryptSync(password, Buffer.from(cred.saltHex, "hex"), expected.length);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      return null;
    }
    return this.issueLocalSession(matchedUserId, matchedUsername, cred.email);
  }

  async getUsername(userId: string): Promise<string | null> {
    return this.profiles.get(userId)?.username ?? null;
  }

  async getAccountCreatedAt(userId: string): Promise<string | null> {
    return this.profiles.get(userId)?.createdAt ?? null;
  }

  async getPublicPlayerLeaderboard(limit = 25): Promise<PublicLeaderboardPlayerEntry[]> {
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(50, Math.floor(limit))) : 25;
    const bestByUser = new Map<string, PublicLeaderboardPlayerEntry>();
    for (const [saveKey, rec] of this.saves.entries()) {
      const userId = saveKey.split(":")[0] ?? "";
      const username = this.profiles.get(userId)?.username;
      if (!username) continue;
      const level = Math.max(1, Math.min(100, Math.floor(rec.save.player.level ?? 1)));
      const xp = Math.max(0, Math.floor(rec.save.player.xp ?? 0));
      const classId = rec.save.classId ?? "prism_knight";
      const bossKills = Array.isArray(rec.save.defeatedBossIds) ? rec.save.defeatedBossIds.length : 0;
      const score = level * 1000 + bossKills * 250 + Math.min(999, xp);
      const prev = bestByUser.get(username.toLowerCase());
      if (!prev || score > prev.score) {
        bestByUser.set(username.toLowerCase(), {
          username,
          classId,
          level,
          score,
          bossKills,
          metricLabel: bossKills > 0 ? `Lực chiến · ${bossKills} Boss` : "Cấp & XP",
        });
      }
    }
    return Array.from(bestByUser.values())
      .sort((a, b) => b.level - a.level || b.score - a.score || a.username.localeCompare(b.username, "en"))
      .slice(0, safeLimit);
  }

  async isUsernameAvailable(username: string): Promise<boolean> {
    return (await this.findUserIdByUsername(username)) === null;
  }

  async findUserIdByUsername(username: string): Promise<SocialContact | null> {
    const target = username.trim().toLowerCase();
    for (const [userId, profile] of this.profiles.entries()) {
      if (profile.username.toLowerCase() === target) {
        return { userId, username: profile.username };
      }
    }
    return null;
  }

  async getSave(userId: string, characterSlot: number): Promise<PlayerSaveRecord | null> {
    const rec = this.saves.get(`${userId}:${characterSlot}`);
    return rec ? structuredClone(rec) : null;
  }

  async putSave(
    userId: string,
    characterSlot: number,
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<PlayerSaveRecord> {
    if (!this.profiles.has(userId)) {
      throw new PlayerDataError("Không tìm thấy hồ sơ người chơi.", 404);
    }
    const cleaned = sanitizeSaveData(save);
    if (!cleaned) throw new PlayerDataError("Save không hợp lệ.", 400);
    const idemKey = `${userId}:${idempotencyKey}`;
    const saveJson = JSON.stringify(cleaned);
    const prior = this.saveIdempotency.get(idemKey);
    if (prior) {
      if (prior.slot !== characterSlot || prior.saveJson !== saveJson) {
        throw new PlayerDataError("Idempotency-Key đã dùng cho dữ liệu khác.", 409);
      }
      return structuredClone(prior.response);
    }
    const key = `${userId}:${characterSlot}`;
    const current = this.saves.get(key);
    if ((current?.version ?? 0) !== expectedVersion) {
      throw new PlayerDataError("Save cloud đã thay đổi trên thiết bị khác.", 409);
    }
    const next: PlayerSaveRecord = {
      save: cleaned,
      version: expectedVersion + 1,
      updatedAt: new Date().toISOString(),
    };
    this.saves.set(key, structuredClone(next));
    this.saveIdempotency.set(idemKey, { slot: characterSlot, saveJson, response: structuredClone(next) });
    return next;
  }

  async cleanupExpiredIdempotencyKeys(): Promise<number> {
    const count = this.saveIdempotency.size + this.lootIdempotency.size;
    this.saveIdempotency.clear();
    this.lootIdempotency.clear();
    return count;
  }

  async getLootPityState(userId: string, characterSlot = 1): Promise<PlayerLootPityState> {
    const state = this.lootStates.get(`${userId}:${characterSlot}`);
    if (!state) {
      return {
        pityCounters: {},
        totalRolls: 0,
        updatedAt: new Date(0).toISOString(),
      };
    }
    return structuredClone(state);
  }

  async getLootRollByIdempotency(
    userId: string,
    idempotencyKey: string,
    requestHash: string
  ): Promise<LootRollResult | null> {
    const cached = this.lootIdempotency.get(`${userId}:${idempotencyKey}`);
    if (!cached) return null;
    if (cached.requestHash !== requestHash) {
      throw new PlayerDataError("Idempotency-Key đã được dùng cho yêu cầu loot khác.", 409);
    }
    return structuredClone(cached.result);
  }

  async commitLootRoll(input: CommitLootRollInput): Promise<LootRollResult> {
    const idemKey = `${input.userId}:${input.idempotencyKey}`;
    const existing = this.lootIdempotency.get(idemKey);
    if (existing) {
      if (existing.requestHash !== input.requestHash) {
        throw new PlayerDataError("Idempotency-Key đã được dùng cho yêu cầu loot khác.", 409);
      }
      return structuredClone(existing.result);
    }
    const stateKey = `${input.userId}:${input.characterSlot}`;
    const prev = this.lootStates.get(stateKey);
    const updatedAt = new Date().toISOString();
    const nextState: PlayerLootPityState = {
      pityCounters: { ...input.nextPityCounters },
      totalRolls: (prev?.totalRolls ?? 0) + 1,
      updatedAt,
    };
    this.lootStates.set(stateKey, nextState);
    const rollId = randomUUID();
    this.lootLogs.push({
      rollId,
      userId: input.userId,
      mapId: input.mapId,
      sourceKind: input.sourceKind,
      sourceId: input.sourceId,
    });
    const result: LootRollResult = {
      rollId,
      mapId: input.mapId,
      sourceKind: input.sourceKind,
      sourceId: input.sourceId,
      drops: structuredClone(input.drops),
      goldBonus: input.goldBonus,
      pityCounters: { ...nextState.pityCounters },
      totalRolls: nextState.totalRolls,
      updatedAt,
      serverAuthoritative: true,
    };
    this.lootIdempotency.set(idemKey, {
      requestHash: input.requestHash,
      result: structuredClone(result),
    });
    return result;
  }

  async getSocialData(userId: string): Promise<PlayerSocialData> {
    const toContacts = (relation: "friend" | "blocked"): SocialContact[] =>
      Array.from(this.relationships.get(`${userId}:${relation}`) ?? []).flatMap((targetId) => {
        const username = this.profiles.get(targetId)?.username;
        return username ? [{ userId: targetId, username }] : [];
      });
    return { friends: toContacts("friend"), blocked: toContacts("blocked") };
  }

  async setSocialRelationship(
    userId: string,
    username: string,
    relation: "friend" | "blocked",
    enabled: boolean
  ): Promise<SocialContact> {
    const target = await this.findUserIdByUsername(username);
    if (!target) throw new PlayerDataError("Không tìm thấy người chơi.", 404);
    if (target.userId === userId) throw new PlayerDataError("Không thể thao tác với chính mình.", 400);
    const key = `${userId}:${relation}`;
    const set = this.relationships.get(key) ?? new Set<string>();
    if (enabled) set.add(target.userId);
    else set.delete(target.userId);
    this.relationships.set(key, set);
    return target;
  }

  async createChatReport(reporterId: string, username: string, reason: string): Promise<void> {
    const target = await this.findUserIdByUsername(username);
    if (!target) throw new PlayerDataError("Không tìm thấy người chơi.", 404);
    if (target.userId === reporterId) throw new PlayerDataError("Không thể báo cáo chính mình.", 400);
    this.chatReports.push({ reporterId, reportedUserId: target.userId, reason, status: "open" });
  }

  async getActiveChatMute(userId: string): Promise<{ expiresAt: number; reason: string } | null> {
    const m = this.mutes.get(userId);
    return m && m.expiresAt > Date.now() ? m : null;
  }

  async setChatMute(username: string, expiresAt: number, reason: string): Promise<SocialContact> {
    const target = await this.findUserIdByUsername(username);
    if (!target) throw new PlayerDataError("Không tìm thấy người chơi.", 404);
    this.mutes.set(target.userId, { expiresAt, reason });
    return target;
  }

  // Mailbox
  async listMailbox(userId: string, limit = MAIL_MAX_MESSAGES): Promise<MailboxMessage[]> {
    const now = Date.now();
    return Array.from(this.mails.values())
      .filter((m) => m.recipientUserId === userId && !m.deletedAt && Date.parse(m.expiresAt) > now)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, Math.min(MAIL_MAX_MESSAGES, limit))
      .map((m) => {
        const { deletedAt: _d, ...clean } = m;
        return structuredClone(clean);
      });
  }

  async getMailById(userId: string, mailId: string): Promise<MailboxMessage | null> {
    const m = this.mails.get(mailId);
    if (!m || m.recipientUserId !== userId || m.deletedAt) return null;
    const { deletedAt: _d, ...clean } = m;
    return structuredClone(clean);
  }

  async deliverMail(input: DeliverMailInput): Promise<{ mail: MailboxMessage; duplicate: boolean }> {
    if (!this.profiles.has(input.recipientUserId)) {
      throw new PlayerDataError("Không tìm thấy người nhận.", 404);
    }
    if (input.sourceRef) {
      for (const existing of this.mails.values()) {
        if (
          existing.recipientUserId === input.recipientUserId &&
          existing.sourceType === input.sourceType &&
          existing.sourceRef === input.sourceRef
        ) {
          const { deletedAt: _d, ...clean } = existing;
          return { mail: structuredClone(clean), duplicate: true };
        }
      }
    }
    const stored: StoredMail = {
      id: randomUUID(),
      recipientUserId: input.recipientUserId,
      senderUserId: input.senderUserId ?? null,
      senderName: input.senderName,
      mailType: input.mailType,
      subject: input.subject,
      body: input.body,
      attachments: structuredClone(input.attachments),
      sourceType: input.sourceType,
      sourceRef: input.sourceRef ?? null,
      isRead: false,
      readAt: null,
      claimedAt: null,
      deletedAt: null,
      expiresAt: input.expiresAt,
      createdAt: new Date().toISOString(),
    };
    this.mails.set(stored.id, stored);
    const { deletedAt: _d, ...clean } = stored;
    return { mail: structuredClone(clean), duplicate: false };
  }

  async markMailRead(userId: string, mailId: string): Promise<MailboxMessage | null> {
    const m = this.mails.get(mailId);
    if (!m || m.recipientUserId !== userId || m.deletedAt) return null;
    m.isRead = true;
    m.readAt ??= new Date().toISOString();
    const { deletedAt: _d, ...clean } = m;
    return structuredClone(clean);
  }

  async deleteMail(userId: string, mailId: string): Promise<boolean> {
    const m = this.mails.get(mailId);
    if (!m || m.recipientUserId !== userId || m.deletedAt) return false;
    const hasUnclaimed = !m.claimedAt && m.attachments.some((a) => !a.claimed);
    if (hasUnclaimed) {
      throw new PlayerDataError("Không thể xóa thư vẫn còn phần thưởng chưa nhận.", 409);
    }
    m.deletedAt = new Date().toISOString();
    return true;
  }

  async deleteReadClaimedMails(userId: string): Promise<number> {
    let deleted = 0;
    const nowIso = new Date().toISOString();
    for (const m of this.mails.values()) {
      if (m.recipientUserId !== userId || m.deletedAt) continue;
      const canDelete = m.isRead && (Boolean(m.claimedAt) || m.attachments.every((a) => a.claimed));
      if (canDelete) {
        m.deletedAt = nowIso;
        deleted += 1;
      }
    }
    return deleted;
  }

  async claimMailTransaction(input: ClaimMailTxInput): Promise<MailboxClaimResponse> {
    const prior = this.claimLogs.find(
      (l) => l.userId === input.userId && l.idempotencyKey === input.idempotencyKey
    );
    if (prior) {
      if (prior.mailId !== input.mailId) {
        throw new PlayerDataError("Idempotency-Key đã được sử dụng cho thư khác.", 409);
      }
      return { ...structuredClone(prior.response), replayed: true };
    }
    const mail = this.mails.get(input.mailId);
    if (!mail || mail.recipientUserId !== input.userId || mail.deletedAt) {
      throw new PlayerDataError("Không tìm thấy thư hoặc bạn không có quyền sở hữu.", 404);
    }
    if (Date.parse(mail.expiresAt) <= Date.now()) {
      throw new PlayerDataError("Thư đã hết hạn nhận thưởng.", 410);
    }
    if (mail.claimedAt) {
      throw new PlayerDataError("Phần thưởng trong thư này đã được nhận.", 409);
    }
    const saveKey = `${input.userId}:1`;
    const currentSave = this.saves.get(saveKey);
    if ((currentSave?.version ?? 0) !== input.expectedSaveVersion) {
      throw new PlayerDataError("Save cloud đang đồng bộ ở phiên khác, hãy thử nhận lại.", 409);
    }
    const cleaned = sanitizeSaveData(input.newSave);
    if (!cleaned) throw new PlayerDataError("Save sau nhận thưởng không hợp lệ.", 400);

    const nowIso = new Date().toISOString();
    const nextSave: PlayerSaveRecord = {
      save: cleaned,
      version: input.expectedSaveVersion + 1,
      updatedAt: nowIso,
    };
    this.saves.set(saveKey, structuredClone(nextSave));

    mail.attachments = structuredClone(input.updatedAttachments);
    mail.isRead = true;
    mail.readAt ??= nowIso;
    mail.claimedAt = input.markFullyClaimed ? nowIso : null;

    const { deletedAt: _d, ...cleanMail } = mail;
    const response: MailboxClaimResponse = {
      mail: structuredClone(cleanMail),
      status: input.status,
      claimedAttachments: structuredClone(input.claimedAttachments),
      remainingAttachments: structuredClone(input.remainingAttachments),
      save: structuredClone(nextSave.save),
      version: nextSave.version,
      updatedAt: nextSave.updatedAt,
      replayed: false,
    };

    this.claimLogs.unshift({
      id: randomUUID(),
      mailId: mail.id,
      mailSubject: mail.subject,
      userId: input.userId,
      idempotencyKey: input.idempotencyKey,
      claimedAttachments: structuredClone(input.claimedAttachments),
      remainingAttachments: structuredClone(input.remainingAttachments),
      status: input.status,
      createdAt: nowIso,
      response: structuredClone(response),
    });

    return response;
  }

  async listMailboxClaimLogs(userId: string, limit = 50): Promise<MailboxClaimLogEntry[]> {
    return this.claimLogs
      .filter((l) => l.userId === userId)
      .slice(0, limit)
      .map(({ response: _r, ...entry }) => structuredClone(entry));
  }

  async listRecentMailDeliveries(limit = 100): Promise<MailboxMessage[]> {
    return Array.from(this.mails.values())
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, limit)
      .map(({ deletedAt: _d, ...m }) => structuredClone(m));
  }

  async cleanupExpiredMailboxMessages(): Promise<number> {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let removed = 0;
    for (const [id, mail] of this.mails.entries()) {
      if (Date.parse(mail.expiresAt) < cutoff) {
        this.mails.delete(id);
        removed += 1;
      }
    }
    return removed;
  }

  // Admin RBAC, Bans, Items, Audit & Monitoring
  async getUserRole(userId: string): Promise<StaffRole> {
    return this.roles.get(userId) ?? "player";
  }

  async setUserRole(userId: string, role: StaffRole): Promise<StaffRole> {
    if (!this.profiles.has(userId)) throw new PlayerDataError("Không tìm thấy người chơi.", 404);
    this.roles.set(userId, role);
    return role;
  }

  async getActiveBan(userId: string): Promise<PlayerBanRecord | null> {
    const ban = this.bans.get(userId);
    if (!ban || !ban.active) return null;
    if (ban.expiresAt && Date.parse(ban.expiresAt) <= Date.now()) return null;
    return structuredClone(ban);
  }

  async setPlayerBan(
    userId: string,
    bannedBy: string | null,
    reason: string,
    expiresAt: string | null
  ): Promise<PlayerBanRecord> {
    if (!this.profiles.has(userId)) throw new PlayerDataError("Không tìm thấy người chơi.", 404);
    const nowIso = new Date().toISOString();
    const record: PlayerBanRecord = {
      userId,
      bannedBy,
      reason,
      expiresAt,
      active: true,
      createdAt: this.bans.get(userId)?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
    this.bans.set(userId, record);
    return structuredClone(record);
  }

  async unbanPlayer(userId: string): Promise<boolean> {
    const existing = this.bans.get(userId);
    if (existing) {
      existing.active = false;
      existing.updatedAt = new Date().toISOString();
    }
    return true;
  }

  async listAllPlayerProfiles(query?: string): Promise<PlayerProfileSummary[]> {
    const q = (query ?? "").trim().toLowerCase();
    const out: PlayerProfileSummary[] = [];
    for (const [userId, profile] of this.profiles.entries()) {
      if (q && !profile.username.toLowerCase().includes(q) && !userId.toLowerCase().includes(q)) continue;
      const sv = this.saves.get(`${userId}:1`);
      const ban = await this.getActiveBan(userId);
      const mute = await this.getActiveChatMute(userId);
      out.push({
        userId,
        username: profile.username,
        createdAt: profile.createdAt,
        role: this.roles.get(userId) ?? "player",
        save: sv ? structuredClone(sv.save) : null,
        saveVersion: sv?.version ?? 0,
        lastSavedAt: sv?.updatedAt ?? null,
        ban,
        mutedUntil: mute?.expiresAt ?? 0,
      });
    }
    return out;
  }

  async listItemOverrides(): Promise<ItemCatalogOverride[]> {
    return Array.from(this.itemOverrides.values()).map((o) => structuredClone(o));
  }

  async upsertItemOverride(
    itemId: string,
    patch: Partial<Pick<ItemCatalogOverride, "enabled" | "buyPrice" | "sellPrice" | "tradable" | "notes">>,
    updatedBy: string | null
  ): Promise<ItemCatalogOverride> {
    const prev = this.itemOverrides.get(itemId);
    const next: ItemCatalogOverride = {
      itemId,
      enabled: patch.enabled ?? prev?.enabled ?? true,
      buyPrice: patch.buyPrice !== undefined ? patch.buyPrice : prev?.buyPrice ?? null,
      sellPrice: patch.sellPrice !== undefined ? patch.sellPrice : prev?.sellPrice ?? null,
      tradable: patch.tradable ?? prev?.tradable ?? true,
      notes: patch.notes !== undefined ? patch.notes : prev?.notes ?? "",
      updatedBy,
      updatedAt: new Date().toISOString(),
    };
    this.itemOverrides.set(itemId, next);
    return structuredClone(next);
  }

  async recordItemAuditLog(input: ItemAuditInput): Promise<void> {
    this.itemAuditLogs.unshift({
      id: randomUUID(),
      targetUserId: input.targetUserId,
      targetUsername: this.profiles.get(input.targetUserId)?.username,
      actorUserId: input.actorUserId ?? null,
      actorUsername: input.actorUserId ? this.profiles.get(input.actorUserId)?.username : undefined,
      action: input.action,
      itemId: input.itemId ?? null,
      qtyDelta: input.qtyDelta ?? 0,
      goldDelta: input.goldDelta ?? 0,
      source: input.source,
      metadata: structuredClone(input.metadata ?? {}),
      createdAt: new Date().toISOString(),
    });
  }

  async listItemAuditLogs(filter?: {
    userId?: string;
    itemId?: string;
    limit?: number;
  }): Promise<ItemAuditLogEntry[]> {
    return this.itemAuditLogs
      .filter((l) => (!filter?.userId || l.targetUserId === filter.userId) && (!filter?.itemId || l.itemId === filter.itemId))
      .slice(0, filter?.limit ?? 80)
      .map((l) => structuredClone(l));
  }

  async recordAdminAuditLog(input: AdminAuditInput): Promise<void> {
    this.adminAuditLogs.unshift({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      actorUsername: input.actorUsername,
      actorRole: input.actorRole,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      details: structuredClone(input.details ?? {}),
      ipAddress: input.ipAddress ?? null,
      createdAt: new Date().toISOString(),
    });
  }

  async listAdminAuditLogs(filter?: {
    action?: string;
    actor?: string;
    limit?: number;
  }): Promise<AdminAuditLogEntry[]> {
    return this.adminAuditLogs
      .filter(
        (l) =>
          (!filter?.action || l.action === filter.action) &&
          (!filter?.actor || l.actorUsername.toLowerCase().includes(filter.actor.toLowerCase()))
      )
      .slice(0, filter?.limit ?? 100)
      .map((l) => structuredClone(l));
  }

  async recordSystemEvent(input: SystemEventInput): Promise<void> {
    this.systemEvents.unshift({
      id: randomUUID(),
      severity: input.severity,
      category: input.category,
      message: input.message,
      userId: input.userId ?? null,
      username: input.userId ? this.profiles.get(input.userId)?.username ?? null : null,
      metadata: structuredClone(input.metadata ?? {}),
      createdAt: new Date().toISOString(),
    });
    if (this.systemEvents.length > 500) this.systemEvents.length = 500;
  }

  async listSystemEvents(filter?: { category?: string; limit?: number }): Promise<SystemEventRecord[]> {
    return this.systemEvents
      .filter((e) => !filter?.category || e.category === filter.category)
      .slice(0, filter?.limit ?? 80)
      .map((e) => structuredClone(e));
  }

  async countOpenReports(): Promise<number> {
    return this.chatReports.filter((r) => r.status === "open").length;
  }

  async pingDatabase(): Promise<{ ok: boolean; latencyMs: number }> {
    return { ok: true, latencyMs: 1 };
  }

  // OAuth2 Super Admin Identities & Independent Cross-Device Sessions
  private readonly confirmedSuperAdminLogins = new Map<number, string>();
  private readonly adminSessions = new Map<string, AdminSessionInfo & { tokenHash: string }>();

  async getConfirmedSuperAdminLogin(providerUserId: number): Promise<string | null> {
    return this.confirmedSuperAdminLogins.get(providerUserId) ?? null;
  }

  async confirmSuperAdminIdentity(providerUserId: number, providerLogin: string): Promise<void> {
    this.confirmedSuperAdminLogins.set(providerUserId, providerLogin);
  }

  async createAdminSession(input: {
    id: string;
    tokenHash: string;
    providerUserId: number;
    providerLogin: string;
    displayName: string;
    role: "super_admin";
    deviceLabel: string;
    ipAddress: string | null;
    expiresAt: string;
  }): Promise<AdminSessionInfo> {
    const nowIso = new Date().toISOString();
    const record: AdminSessionInfo & { tokenHash: string } = {
      id: input.id,
      tokenHash: input.tokenHash,
      providerUserId: input.providerUserId,
      providerLogin: input.providerLogin,
      displayName: input.displayName,
      role: "super_admin",
      deviceLabel: input.deviceLabel,
      ipAddress: input.ipAddress,
      createdAt: nowIso,
      lastSeenAt: nowIso,
      expiresAt: input.expiresAt,
      revokedAt: null,
    };
    this.adminSessions.set(record.id, record);
    const { tokenHash: _h, ...clean } = record;
    return structuredClone(clean);
  }

  async getAdminSessionByTokenHash(tokenHash: string): Promise<AdminSessionInfo | null> {
    for (const s of this.adminSessions.values()) {
      if (s.tokenHash === tokenHash) {
        const { tokenHash: _h, ...clean } = s;
        return structuredClone(clean);
      }
    }
    return null;
  }

  async touchAdminSession(sessionId: string): Promise<void> {
    const s = this.adminSessions.get(sessionId);
    if (s) s.lastSeenAt = new Date().toISOString();
  }

  async revokeAdminSession(sessionId: string): Promise<boolean> {
    const s = this.adminSessions.get(sessionId);
    if (!s || s.revokedAt) return false;
    s.revokedAt = new Date().toISOString();
    return true;
  }

  async listActiveAdminSessions(): Promise<AdminSessionInfo[]> {
    const now = Date.now();
    return Array.from(this.adminSessions.values())
      .filter((s) => !s.revokedAt && Date.parse(s.expiresAt) > now)
      .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))
      .map(({ tokenHash: _h, ...clean }) => structuredClone(clean));
  }

  async cleanupExpiredAdminSessions(): Promise<number> {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let removed = 0;
    for (const [id, s] of this.adminSessions) {
      if (Date.parse(s.expiresAt) < cutoff || (s.revokedAt && Date.parse(s.revokedAt) < cutoff)) {
        this.adminSessions.delete(id);
        removed += 1;
      }
    }
    return removed;
  }
}
