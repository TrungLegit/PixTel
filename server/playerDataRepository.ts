import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { LootSourceKind, MapId, RolledDrop, SaveDataV2 } from "../src/data/types";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import {
  MAIL_MAX_MESSAGES,
  type AdminAuditLogEntry,
  type AdminSessionInfo,
  type ItemAuditLogEntry,
  type ItemCatalogOverride,
  type MailAttachment,
  type MailboxClaimLogEntry,
  type MailboxClaimResponse,
  type MailboxMessage,
  type MailType,
  type PlayerBanRecord,
  type StaffRole,
  type SystemEventRecord,
} from "../src/net/mailboxTypes";
import { SupabaseTradeStore, type TradeStore } from "./tradeService";
import { SupabaseGuildStore, type GuildStore } from "./guildService";
import {
  SupabaseGuildVaultMissionStore,
  type GuildVaultAndMissionBackend,
} from "./guildVaultAndMissions";
import { SupabaseMailboxStore, type MailboxStore } from "./mailboxService";
import { SupabaseAttendanceStore, type AttendanceStore } from "./attendanceService";
import { SupabaseEventStore, type EventStore } from "./eventService";
import { SupabaseGiftCodeStore, type GiftCodeStore } from "./giftCodeService";
import { PlayerDataError } from "./playerDataError";

export { PlayerDataError };

export interface PlayerSaveRecord {
  save: SaveDataV2;
  version: number;
  updatedAt: string;
}

export interface PlayerLootPityState {
  pityCounters: Record<string, number>;
  totalRolls: number;
  updatedAt: string;
}

export interface CommitLootRollInput {
  userId: string;
  characterSlot: number;
  idempotencyKey: string;
  requestHash: string;
  mapId: MapId;
  sourceKind: LootSourceKind;
  sourceId: string;
  nextPityCounters: Record<string, number>;
  drops: RolledDrop[];
  goldBonus: number;
  luck: number;
}

export interface LootRollResult {
  rollId: string;
  mapId: MapId;
  sourceKind: LootSourceKind;
  sourceId: string;
  drops: RolledDrop[];
  goldBonus: number;
  pityCounters: Record<string, number>;
  totalRolls: number;
  updatedAt: string;
  serverAuthoritative: true;
}

export interface PublicLeaderboardPlayerEntry {
  username: string;
  classId: string;
  level: number;
  score: number;
  bossKills: number;
  metricLabel: string;
  guildTag?: string;
}

export interface SocialContact {
  userId: string;
  username: string;
}

export interface PlayerSocialData {
  friends: SocialContact[];
  blocked: SocialContact[];
}

export interface PlayerProfileSummary {
  userId: string;
  username: string;
  createdAt: string;
  role: StaffRole;
  save: SaveDataV2 | null;
  saveVersion: number;
  lastSavedAt: string | null;
  ban: PlayerBanRecord | null;
  mutedUntil: number;
}

export interface DeliverMailInput {
  recipientUserId: string;
  senderUserId?: string | null;
  senderName: string;
  mailType: MailType;
  subject: string;
  body: string;
  attachments: MailAttachment[];
  sourceType: string;
  sourceRef?: string | null;
  expiresAt: string;
}

export interface ClaimMailTxInput {
  userId: string;
  mailId: string;
  idempotencyKey: string;
  newSave: SaveDataV2;
  expectedSaveVersion: number;
  updatedAttachments: MailAttachment[];
  claimedAttachments: MailAttachment[];
  remainingAttachments: MailAttachment[];
  status: "claimed" | "partial_inventory_full";
  markFullyClaimed: boolean;
}

export interface AdminAuditInput {
  actorUserId: string | null;
  actorUsername: string;
  actorRole: StaffRole | "system";
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface ItemAuditInput {
  targetUserId: string;
  actorUserId?: string | null;
  action: string;
  itemId?: string | null;
  qtyDelta?: number;
  goldDelta?: number;
  source: string;
  metadata?: Record<string, unknown>;
}

export interface SystemEventInput {
  severity: "info" | "warn" | "error" | "critical";
  category: "system_error" | "suspicious_activity" | "auth" | "mailbox" | "admin";
  message: string;
  userId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface PlayerDataRepository {
  getUsername(userId: string): Promise<string | null>;
  /** Sanitized public leaderboard summary (no userId, email, tokens, or raw saves). */
  getPublicPlayerLeaderboard?(limit: number): Promise<PublicLeaderboardPlayerEntry[]>;
  /** Authoritative account creation timestamp (profiles.created_at) for LiveOps eligibility gates. */
  getAccountCreatedAt?(userId: string): Promise<string | null>;
  isUsernameAvailable?(username: string): Promise<boolean>;
  registerAccount?(
    email: string,
    username: string,
    password: string
  ): Promise<{
    session: {
      access_token: string;
      refresh_token: string;
      expires_in: number;
      expires_at?: number;
      token_type: string;
      user: { id: string; email?: string; user_metadata?: Record<string, unknown> };
    };
    userId: string;
    username: string;
  }>;
  signInWithUsernameOrEmail?(
    identifier: string,
    password: string
  ): Promise<{
    session: {
      access_token: string;
      refresh_token: string;
      expires_in: number;
      expires_at?: number;
      token_type: string;
      user: { id: string; user_metadata?: Record<string, unknown> };
    };
    userId: string;
    username: string;
  } | null>;
  requestPasswordResetByIdentifier?(identifier: string, redirectTo: string): Promise<void>;
  getSave(userId: string, characterSlot: number): Promise<PlayerSaveRecord | null>;
  putSave(
    userId: string,
    characterSlot: number,
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<PlayerSaveRecord>;
  cleanupExpiredIdempotencyKeys(): Promise<number>;
  getLootPityState?(userId: string, characterSlot?: number): Promise<PlayerLootPityState>;
  getLootRollByIdempotency?(
    userId: string,
    idempotencyKey: string,
    requestHash: string
  ): Promise<LootRollResult | null>;
  commitLootRoll?(input: CommitLootRollInput): Promise<LootRollResult>;
  getTradeStore?(): TradeStore | null;
  getGuildStore?(): GuildStore | null;
  getGuildVaultMissionStore?(): GuildVaultAndMissionBackend | null;
  getMailboxStore?(): MailboxStore | null;
  getAttendanceStore?(): AttendanceStore | null;
  getEventStore?(): EventStore | null;
  getGiftCodeStore?(): GiftCodeStore | null;
  getSocialData?(userId: string): Promise<PlayerSocialData>;
  setSocialRelationship?(
    userId: string,
    username: string,
    relation: "friend" | "blocked",
    enabled: boolean
  ): Promise<SocialContact>;
  createChatReport?(reporterId: string, username: string, reason: string): Promise<void>;
  getActiveChatMute?(userId: string): Promise<{ expiresAt: number; reason: string } | null>;
  setChatMute?(username: string, expiresAt: number, reason: string): Promise<SocialContact>;

  // Mailbox & Reward Delivery
  listMailbox?(userId: string, limit?: number): Promise<MailboxMessage[]>;
  getMailById?(userId: string, mailId: string): Promise<MailboxMessage | null>;
  deliverMail?(input: DeliverMailInput): Promise<{ mail: MailboxMessage; duplicate: boolean }>;
  markMailRead?(userId: string, mailId: string): Promise<MailboxMessage | null>;
  deleteMail?(userId: string, mailId: string): Promise<boolean>;
  deleteReadClaimedMails?(userId: string): Promise<number>;
  claimMailTransaction?(input: ClaimMailTxInput): Promise<MailboxClaimResponse>;
  listMailboxClaimLogs?(userId: string, limit?: number): Promise<MailboxClaimLogEntry[]>;
  listRecentMailDeliveries?(limit?: number): Promise<MailboxMessage[]>;
  cleanupExpiredMailboxMessages?(): Promise<number>;

  // Admin RBAC, Bans, Player Management, Items, Monitoring & Audit
  getUserRole?(userId: string): Promise<StaffRole>;
  setUserRole?(userId: string, role: StaffRole, grantedBy: string | null): Promise<StaffRole>;
  getActiveBan?(userId: string): Promise<PlayerBanRecord | null>;
  setPlayerBan?(
    userId: string,
    bannedBy: string | null,
    reason: string,
    expiresAt: string | null
  ): Promise<PlayerBanRecord>;
  unbanPlayer?(userId: string): Promise<boolean>;
  listAllPlayerProfiles?(query?: string): Promise<PlayerProfileSummary[]>;
  findUserIdByUsername?(username: string): Promise<SocialContact | null>;
  listItemOverrides?(): Promise<ItemCatalogOverride[]>;
  upsertItemOverride?(
    itemId: string,
    patch: Partial<Pick<ItemCatalogOverride, "enabled" | "buyPrice" | "sellPrice" | "tradable" | "notes">>,
    updatedBy: string | null
  ): Promise<ItemCatalogOverride>;
  recordItemAuditLog?(input: ItemAuditInput): Promise<void>;
  listItemAuditLogs?(filter?: { userId?: string; itemId?: string; limit?: number }): Promise<ItemAuditLogEntry[]>;
  recordAdminAuditLog?(input: AdminAuditInput): Promise<void>;
  listAdminAuditLogs?(filter?: { action?: string; actor?: string; limit?: number }): Promise<AdminAuditLogEntry[]>;
  recordSystemEvent?(input: SystemEventInput): Promise<void>;
  listSystemEvents?(filter?: { category?: string; limit?: number }): Promise<SystemEventRecord[]>;
  countOpenReports?(): Promise<number>;
  pingDatabase?(): Promise<{ ok: boolean; latencyMs: number }>;

  // OAuth2 Super Admin Identities & Independent Cross-Device Sessions
  getConfirmedSuperAdminLogin?(providerUserId: number): Promise<string | null>;
  confirmSuperAdminIdentity?(providerUserId: number, providerLogin: string): Promise<void>;
  createAdminSession?(input: {
    id: string;
    tokenHash: string;
    providerUserId: number;
    providerLogin: string;
    displayName: string;
    role: "super_admin";
    deviceLabel: string;
    ipAddress: string | null;
    expiresAt: string;
  }): Promise<AdminSessionInfo>;
  getAdminSessionByTokenHash?(tokenHash: string): Promise<AdminSessionInfo | null>;
  touchAdminSession?(sessionId: string): Promise<void>;
  revokeAdminSession?(sessionId: string): Promise<boolean>;
  listActiveAdminSessions?(): Promise<AdminSessionInfo[]>;
  cleanupExpiredAdminSessions?(): Promise<number>;
}

export interface VerifiedSupabaseOAuthIdentity {
  supabaseUserId: string;
  providerUserId: number;
  providerLogin: string;
}

export interface AccountVerifier {
  getUserId(accessToken: string): Promise<string | null>;
  getVerifiedOAuthIdentity?(accessToken: string): Promise<VerifiedSupabaseOAuthIdentity | null>;
}

export interface SupabasePlayerData extends PlayerDataRepository, AccountVerifier {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizePityCounters(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};
  const out: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (typeof key === "string" && key.length <= 96 && typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
      out[key] = Math.floor(raw);
    }
  }
  return out;
}

function lootResultFromDatabase(value: unknown): LootRollResult {
  if (
    !isRecord(value) ||
    typeof value.rollId !== "string" ||
    typeof value.mapId !== "string" ||
    typeof value.sourceKind !== "string" ||
    typeof value.sourceId !== "string" ||
    !Array.isArray(value.drops) ||
    typeof value.goldBonus !== "number" ||
    typeof value.totalRolls !== "number" ||
    typeof value.updatedAt !== "string"
  ) {
    throw new PlayerDataError("Dữ liệu loot từ cơ sở dữ liệu không hợp lệ.", 502);
  }
  return {
    rollId: value.rollId,
    mapId: value.mapId as MapId,
    sourceKind: value.sourceKind as LootSourceKind,
    sourceId: value.sourceId,
    drops: value.drops as RolledDrop[],
    goldBonus: Math.max(0, Math.floor(value.goldBonus)),
    pityCounters: sanitizePityCounters(value.pityCounters),
    totalRolls: Math.max(0, Math.floor(value.totalRolls)),
    updatedAt: value.updatedAt,
    serverAuthoritative: true,
  };
}

function recordFromDatabase(value: unknown): PlayerSaveRecord {
  if (
    !isRecord(value) ||
    !isRecord(value.save_json) ||
    typeof value.version !== "number" ||
    typeof value.updated_at !== "string"
  ) {
    throw new PlayerDataError("Dữ liệu save từ cơ sở dữ liệu không hợp lệ.", 502);
  }
  const save = sanitizeSaveData(value.save_json);
  if (!save) throw new PlayerDataError("Save cloud không vượt qua bước kiểm tra dữ liệu.", 502);
  return {
    save,
    version: value.version,
    updatedAt: value.updated_at,
  };
}

function mailFromRow(row: Record<string, unknown>): MailboxMessage {
  return {
    id: String(row.id ?? ""),
    recipientUserId: String(row.recipient_user_id ?? ""),
    senderUserId: typeof row.sender_user_id === "string" ? row.sender_user_id : null,
    senderName: String(row.sender_name ?? "Hệ Thống"),
    mailType: String(row.mail_type ?? "system") as MailType,
    subject: String(row.subject ?? ""),
    body: String(row.body ?? ""),
    attachments: Array.isArray(row.attachments) ? (row.attachments as MailAttachment[]) : [],
    sourceType: String(row.source_type ?? "system"),
    sourceRef: typeof row.source_ref === "string" ? row.source_ref : null,
    isRead: row.is_read === true,
    readAt: typeof row.read_at === "string" ? row.read_at : null,
    claimedAt: typeof row.claimed_at === "string" ? row.claimed_at : null,
    expiresAt: String(row.expires_at ?? new Date().toISOString()),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function banFromRow(row: Record<string, unknown>): PlayerBanRecord {
  return {
    userId: String(row.user_id ?? ""),
    bannedBy: typeof row.banned_by === "string" ? row.banned_by : null,
    reason: String(row.reason ?? ""),
    expiresAt: typeof row.expires_at === "string" ? row.expires_at : null,
    active: row.active === true,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function isBanCurrentlyActive(ban: PlayerBanRecord | null, now = Date.now()): boolean {
  if (!ban || !ban.active) return false;
  if (!ban.expiresAt) return true;
  const exp = Date.parse(ban.expiresAt);
  return Number.isFinite(exp) && exp > now;
}

function escapeIlike(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export class SupabasePlayerDataRepository implements SupabasePlayerData {
  constructor(
    private readonly client: SupabaseClient,
    private readonly authClient?: SupabaseClient
  ) {}

  static fromEnvironment(): SupabasePlayerDataRepository | null {
    const url = process.env.SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const anonKey =
      process.env.SUPABASE_ANON_KEY?.trim() ||
      process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
      serviceKey;
    if (!url && !serviceKey) return null;
    if (!url || !serviceKey) {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must both be configured.");
    }
    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const pub = anonKey
      ? createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } })
      : admin;
    return new SupabasePlayerDataRepository(admin, pub);
  }

  async getUserId(accessToken: string): Promise<string | null> {
    const { data, error } = await this.client.auth.getUser(accessToken);
    if (error) {
      if (error.status === 401 || error.status === 403) return null;
      throw new PlayerDataError("Không thể xác thực với Supabase Auth.", 503, { cause: error });
    }
    if (!data.user) return null;
    return data.user.id;
  }

  async getVerifiedOAuthIdentity(accessToken: string): Promise<VerifiedSupabaseOAuthIdentity | null> {
    const { data, error } = await this.client.auth.getUser(accessToken);
    if (error) {
      if (error.status === 401 || error.status === 403) return null;
      throw new PlayerDataError("Không thể xác thực OAuth với Supabase Auth.", 503, { cause: error });
    }
    const user = data.user;
    if (!user || !Array.isArray(user.identities)) return null;
    const oauthIdentity = user.identities.find(
      (ident) => ident.provider === "gitlab" || ident.provider === "keycloak"
    );
    if (!oauthIdentity) return null;

    const identityData = isRecord(oauthIdentity.identity_data) ? oauthIdentity.identity_data : {};
    const rawNumericId =
      oauthIdentity.id ??
      identityData.provider_id ??
      identityData.sub;
    const parsedId =
      typeof rawNumericId === "number"
        ? rawNumericId
        : typeof rawNumericId === "string" && /^\d+$/.test(rawNumericId.trim())
          ? Number(rawNumericId.trim())
          : NaN;
    if (!Number.isSafeInteger(parsedId) || parsedId <= 0) return null;

    const rawLogin =
      identityData.user_name ??
      identityData.preferred_username ??
      identityData.username ??
      identityData.login;
    const providerLogin = typeof rawLogin === "string" ? rawLogin.trim() : "";
    if (!providerLogin) return null;

    return {
      supabaseUserId: user.id,
      providerUserId: parsedId,
      providerLogin,
    };
  }

  async getUsername(userId: string): Promise<string | null> {
    const { data, error } = await this.client
      .from("profiles")
      .select("username")
      .eq("id", userId)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể tải hồ sơ người chơi.", 503, { cause: error });
    }
    return typeof data?.username === "string" ? data.username : null;
  }

  async getAccountCreatedAt(userId: string): Promise<string | null> {
    const { data, error } = await this.client
      .from("profiles")
      .select("created_at")
      .eq("id", userId)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể tải hồ sơ người chơi.", 503, { cause: error });
    }
    return typeof data?.created_at === "string" ? data.created_at : null;
  }

  async getPublicPlayerLeaderboard(limit = 25): Promise<PublicLeaderboardPlayerEntry[]> {
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(50, Math.floor(limit))) : 25;
    const { data, error } = await this.client
      .from("player_saves")
      .select("character_slot, save_json, updated_at, profiles!inner(username)")
      .order("updated_at", { ascending: false })
      .limit(200);
    if (error || !Array.isArray(data)) {
      return [];
    }
    const bestByUser = new Map<string, PublicLeaderboardPlayerEntry>();
    for (const row of data) {
      const profileRel = (row as { profiles?: { username?: unknown } | Array<{ username?: unknown }> }).profiles;
      const username = Array.isArray(profileRel)
        ? typeof profileRel[0]?.username === "string"
          ? profileRel[0].username
          : ""
        : typeof profileRel?.username === "string"
          ? profileRel.username
          : "";
      if (!username) continue;
      const saveObj = (row as { save_json?: Record<string, unknown> }).save_json;
      const playerObj =
        saveObj && typeof saveObj.player === "object" && saveObj.player !== null
          ? (saveObj.player as Record<string, unknown>)
          : null;
      const level =
        typeof playerObj?.level === "number" && Number.isFinite(playerObj.level)
          ? Math.max(1, Math.min(100, Math.floor(playerObj.level)))
          : 1;
      const xp =
        typeof playerObj?.xp === "number" && Number.isFinite(playerObj.xp)
          ? Math.max(0, Math.floor(playerObj.xp))
          : 0;
      const classId =
        typeof saveObj?.classId === "string"
          ? saveObj.classId
          : typeof playerObj?.classId === "string"
            ? playerObj.classId
            : "prism_knight";
      const bossesRaw =
        (saveObj as { defeatedBossIds?: unknown })?.defeatedBossIds ??
        (saveObj as { world?: { bossesDefeated?: unknown } })?.world?.bossesDefeated;
      const bossKills = Array.isArray(bossesRaw) ? bossesRaw.length : 0;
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
    const { data, error } = await this.client
      .from("profiles")
      .select("id")
      .ilike("username", escapeIlike(username))
      .limit(1)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể kiểm tra tên người chơi.", 503, { cause: error });
    }
    return !data;
  }

  async findUserIdByUsername(username: string): Promise<SocialContact | null> {
    const { data, error } = await this.client
      .from("profiles")
      .select("id, username")
      .ilike("username", escapeIlike(username))
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể tìm tài khoản người chơi.", 503, { cause: error });
    }
    if (typeof data?.id !== "string" || typeof data.username !== "string") return null;
    return { userId: data.id, username: data.username };
  }

  async registerAccount(email: string, username: string, password: string) {
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim();
    const available = await this.isUsernameAvailable(cleanUsername);
    if (!available) {
      throw new PlayerDataError("Tên người chơi này đã có người sử dụng. Vui lòng chọn tên khác.", 409);
    }
    const { data: created, error: createErr } = await this.client.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      user_metadata: { username: cleanUsername },
    });
    if (createErr || !created.user) {
      const lower = (createErr?.message ?? "").toLowerCase();
      if (lower.includes("already") || lower.includes("registered")) {
        throw new PlayerDataError("Email này đã được đăng ký. Hãy đăng nhập hoặc bấm 'Quên mật khẩu?'.", 409);
      }
      throw new PlayerDataError(createErr?.message || "Không thể tạo tài khoản mới.", 400);
    }
    const signed = await this.signInWithUsernameOrEmail(cleanEmail, password);
    if (!signed) {
      throw new PlayerDataError("Đã tạo tài khoản nhưng chưa khởi tạo được phiên đăng nhập.", 500);
    }
    return signed;
  }

  async signInWithUsernameOrEmail(identifier: string, password: string) {
    const clean = identifier.trim();
    let resolvedEmail = clean.includes("@") ? clean : "";
    let profileUsername = clean;
    if (!resolvedEmail) {
      const contact = await this.findUserIdByUsername(clean);
      if (!contact) return null;
      profileUsername = contact.username;
      const { data: userRes, error: userErr } = await this.client.auth.admin.getUserById(contact.userId);
      if (userErr || !userRes.user?.email) return null;
      resolvedEmail = userRes.user.email;
    }
    const auth = this.authClient ?? this.client;
    const { data, error } = await auth.auth.signInWithPassword({ email: resolvedEmail, password });
    if (error) {
      if (error.message.toLowerCase().includes("email not confirmed")) {
        throw new PlayerDataError(
          "Email chưa được xác nhận. Hãy kiểm tra hộp thư hoặc bấm 'Gửi lại email xác nhận'.",
          401
        );
      }
      return null;
    }
    if (!data.session || !data.user) return null;
    const resolvedName = (await this.getUsername(data.user.id)) ?? profileUsername;
    return {
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_in: data.session.expires_in,
        expires_at: data.session.expires_at,
        token_type: data.session.token_type,
        user: {
          id: data.user.id,
          user_metadata: data.user.user_metadata,
        },
      },
      userId: data.user.id,
      username: resolvedName,
    };
  }

  async requestPasswordResetByIdentifier(identifier: string, redirectTo: string): Promise<void> {
    const clean = identifier.trim();
    let resolvedEmail = clean.includes("@") ? clean : "";
    if (!resolvedEmail) {
      const contact = await this.findUserIdByUsername(clean);
      if (!contact) return;
      const { data: userRes } = await this.client.auth.admin.getUserById(contact.userId);
      if (!userRes.user?.email) return;
      resolvedEmail = userRes.user.email;
    }
    const auth = this.authClient ?? this.client;
    await auth.auth.resetPasswordForEmail(resolvedEmail, { redirectTo });
  }

  private async findSocialContact(username: string): Promise<SocialContact> {
    const found = await this.findUserIdByUsername(username);
    if (!found) {
      throw new PlayerDataError("Không tìm thấy người chơi.", 404);
    }
    return found;
  }

  async getSocialData(userId: string): Promise<PlayerSocialData> {
    const { data, error } = await this.client
      .from("player_relationships")
      .select("target_user_id, relation")
      .eq("user_id", userId);
    if (error) {
      throw new PlayerDataError("Không thể tải danh sách xã hội.", 503, { cause: error });
    }
    const rows = Array.isArray(data) ? data : [];
    const targetIds = [...new Set(rows.flatMap((row) =>
      typeof row.target_user_id === "string" ? [row.target_user_id] : []
    ))];
    if (targetIds.length === 0) return { friends: [], blocked: [] };
    const { data: profiles, error: profileError } = await this.client
      .from("profiles")
      .select("id, username")
      .in("id", targetIds);
    if (profileError) {
      throw new PlayerDataError("Không thể tải tên người chơi trong danh sách.", 503, { cause: profileError });
    }
    const contacts = new Map<string, SocialContact>();
    for (const profile of profiles ?? []) {
      if (typeof profile.id === "string" && typeof profile.username === "string") {
        contacts.set(profile.id, { userId: profile.id, username: profile.username });
      }
    }
    const friends: SocialContact[] = [];
    const blocked: SocialContact[] = [];
    for (const row of rows) {
      if (typeof row.target_user_id !== "string") continue;
      const contact = contacts.get(row.target_user_id);
      if (!contact) continue;
      if (row.relation === "friend") friends.push(contact);
      if (row.relation === "blocked") blocked.push(contact);
    }
    return { friends, blocked };
  }

  async setSocialRelationship(
    userId: string,
    username: string,
    relation: "friend" | "blocked",
    enabled: boolean
  ): Promise<SocialContact> {
    const contact = await this.findSocialContact(username);
    if (contact.userId === userId) {
      throw new PlayerDataError("Không thể thêm hoặc chặn chính mình.", 400);
    }
    const query = this.client.from("player_relationships");
    const result = enabled
      ? await query.upsert(
          { user_id: userId, target_user_id: contact.userId, relation },
          { onConflict: "user_id,target_user_id,relation" }
        )
      : await query
          .delete()
          .eq("user_id", userId)
          .eq("target_user_id", contact.userId)
          .eq("relation", relation);
    if (result.error) {
      throw new PlayerDataError("Không thể cập nhật danh sách xã hội.", 503, { cause: result.error });
    }
    return contact;
  }

  async createChatReport(reporterId: string, username: string, reason: string): Promise<void> {
    const contact = await this.findSocialContact(username);
    if (contact.userId === reporterId) {
      throw new PlayerDataError("Không thể báo cáo chính mình.", 400);
    }
    const { error } = await this.client.from("chat_reports").insert({
      reporter_id: reporterId,
      reported_user_id: contact.userId,
      reason,
    });
    if (error) {
      throw new PlayerDataError("Không thể gửi báo cáo người chơi.", 503, { cause: error });
    }
  }

  async getActiveChatMute(userId: string): Promise<{ expiresAt: number; reason: string } | null> {
    const { data, error } = await this.client
      .from("chat_mutes")
      .select("expires_at, reason")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể kiểm tra trạng thái chat.", 503, { cause: error });
    }
    if (typeof data?.expires_at !== "string") return null;
    const expiresAt = Date.parse(data.expires_at);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null;
    return { expiresAt, reason: typeof data.reason === "string" ? data.reason : "" };
  }

  async setChatMute(username: string, expiresAt: number, reason: string): Promise<SocialContact> {
    const contact = await this.findSocialContact(username);
    const { error } = await this.client.from("chat_mutes").upsert({
      user_id: contact.userId,
      expires_at: new Date(expiresAt).toISOString(),
      reason,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (error) {
      throw new PlayerDataError("Không thể cập nhật thời hạn chat.", 503, { cause: error });
    }
    return contact;
  }

  async getSave(userId: string, characterSlot: number): Promise<PlayerSaveRecord | null> {
    const { data, error } = await this.client
      .from("player_saves")
      .select("save_json, version, updated_at")
      .eq("user_id", userId)
      .eq("character_slot", characterSlot)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể tải save cloud.", 503, { cause: error });
    }
    return data ? recordFromDatabase(data) : null;
  }

  async putSave(
    userId: string,
    characterSlot: number,
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<PlayerSaveRecord> {
    const { data, error } = await this.client.rpc("save_player_save", {
      p_user_id: userId,
      p_character_slot: characterSlot,
      p_save_json: save,
      p_expected_version: expectedVersion,
      p_idempotency_key: idempotencyKey,
    });
    if (error) {
      if (error.message.includes("save_conflict")) {
        throw new PlayerDataError("Save cloud đã thay đổi trên thiết bị khác.", 409, { cause: error });
      }
      if (error.message.includes("save_too_large")) {
        throw new PlayerDataError("Save vượt quá giới hạn 64 KB.", 413, { cause: error });
      }
      throw new PlayerDataError("Không thể lưu save cloud.", 503, { cause: error });
    }
    return recordFromDatabase(data);
  }

  async getLootPityState(userId: string, characterSlot = 1): Promise<PlayerLootPityState> {
    const { data, error } = await this.client
      .from("player_loot_state")
      .select("pity_counters, total_rolls, updated_at")
      .eq("user_id", userId)
      .eq("character_slot", characterSlot)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể tải trạng thái pity loot.", 503, { cause: error });
    }
    if (!data) {
      return {
        pityCounters: {},
        totalRolls: 0,
        updatedAt: new Date(0).toISOString(),
      };
    }
    return {
      pityCounters: sanitizePityCounters(data.pity_counters),
      totalRolls: typeof data.total_rolls === "number" && Number.isFinite(data.total_rolls)
        ? Math.max(0, Math.floor(data.total_rolls))
        : 0,
      updatedAt: typeof data.updated_at === "string" ? data.updated_at : new Date(0).toISOString(),
    };
  }

  async getLootRollByIdempotency(
    userId: string,
    idempotencyKey: string,
    requestHash: string
  ): Promise<LootRollResult | null> {
    const { data, error } = await this.client
      .from("loot_roll_idempotency")
      .select("request_hash, response")
      .eq("user_id", userId)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể kiểm tra khóa idempotency loot.", 503, { cause: error });
    }
    if (!data) return null;
    if (data.request_hash !== requestHash) {
      throw new PlayerDataError("Idempotency-Key đã được dùng cho yêu cầu loot khác.", 409);
    }
    return lootResultFromDatabase(data.response);
  }

  async commitLootRoll(input: CommitLootRollInput): Promise<LootRollResult> {
    const { data, error } = await this.client.rpc("commit_player_loot_roll", {
      p_user_id: input.userId,
      p_character_slot: input.characterSlot,
      p_idempotency_key: input.idempotencyKey,
      p_request_hash: input.requestHash,
      p_map_id: input.mapId,
      p_source_kind: input.sourceKind,
      p_source_id: input.sourceId,
      p_next_pity_counters: input.nextPityCounters,
      p_drops: input.drops,
      p_gold_bonus: input.goldBonus,
      p_luck: input.luck,
    });
    if (error) {
      if (error.message.includes("idempotency_key_reused")) {
        throw new PlayerDataError("Idempotency-Key đã được dùng cho yêu cầu loot khác.", 409, { cause: error });
      }
      if (error.message.includes("profile_not_found")) {
        throw new PlayerDataError("Không tìm thấy hồ sơ người chơi.", 404, { cause: error });
      }
      if (error.message.includes("loot_invalid")) {
        throw new PlayerDataError("Tham số loot không hợp lệ.", 400, { cause: error });
      }
      throw new PlayerDataError("Không thể ghi nhận kết quả loot trên máy chủ.", 503, { cause: error });
    }
    return lootResultFromDatabase(data);
  }

  getTradeStore(): TradeStore {
    return new SupabaseTradeStore(this.client);
  }

  getGuildStore(): GuildStore {
    return new SupabaseGuildStore(this.client);
  }

  getGuildVaultMissionStore(): GuildVaultAndMissionBackend {
    return new SupabaseGuildVaultMissionStore(this.client);
  }

  getMailboxStore(): MailboxStore {
    return new SupabaseMailboxStore(this.client);
  }

  getAttendanceStore(): AttendanceStore {
    return new SupabaseAttendanceStore(this.client);
  }

  getEventStore(): EventStore {
    return new SupabaseEventStore(this.client);
  }

  getGiftCodeStore(): GiftCodeStore {
    return new SupabaseGiftCodeStore(this.client);
  }

  async cleanupExpiredIdempotencyKeys(): Promise<number> {
    const { data: saveRemoved, error: saveError } = await this.client.rpc(
      "cleanup_expired_save_idempotency_keys"
    );
    if (saveError || typeof saveRemoved !== "number") {
      throw new PlayerDataError("Không thể dọn khóa idempotency hết hạn.", 503, {
        cause: saveError ?? undefined,
      });
    }
    const { data: lootRemoved, error: lootError } = await this.client.rpc(
      "cleanup_expired_loot_idempotency_keys"
    );
    if (lootError || typeof lootRemoved !== "number") {
      throw new PlayerDataError("Không thể dọn khóa idempotency loot hết hạn.", 503, {
        cause: lootError ?? undefined,
      });
    }
    const { data: tradeRemoved, error: tradeError } = await this.client.rpc(
      "cleanup_expired_trade_idempotency_keys"
    );
    if (tradeError || typeof tradeRemoved !== "number") {
      throw new PlayerDataError("Không thể dọn khóa idempotency giao dịch hết hạn.", 503, {
        cause: tradeError ?? undefined,
      });
    }
    const { data: guildRemoved, error: guildError } = await this.client.rpc(
      "cleanup_expired_guild_idempotency_keys"
    );
    if (guildError || typeof guildRemoved !== "number") {
      throw new PlayerDataError("Không thể dọn khóa idempotency bang hội hết hạn.", 503, {
        cause: guildError ?? undefined,
      });
    }
    const { data: vaultRemoved, error: vaultError } = await this.client.rpc(
      "cleanup_expired_guild_vault_idempotency"
    );
    if (vaultError || typeof vaultRemoved !== "number") {
      throw new PlayerDataError("Không thể dọn khóa idempotency kho bang hết hạn.", 503, {
        cause: vaultError ?? undefined,
      });
    }
    const { data: mailboxRemoved, error: mailboxError } = await this.client.rpc(
      "cleanup_expired_mailbox_idempotency_keys"
    );
    if (mailboxError || typeof mailboxRemoved !== "number") {
      throw new PlayerDataError("Không thể dọn khóa idempotency hòm thư hết hạn.", 503, {
        cause: mailboxError ?? undefined,
      });
    }
    const { data: attendanceRemoved, error: attendanceError } = await this.client.rpc(
      "cleanup_expired_attendance_idempotency_keys"
    );
    if (attendanceError || typeof attendanceRemoved !== "number") {
      throw new PlayerDataError("Không thể dọn khóa idempotency điểm danh hết hạn.", 503, {
        cause: attendanceError ?? undefined,
      });
    }
    const { data: eventRemoved, error: eventError } = await this.client.rpc(
      "cleanup_expired_event_idempotency_keys"
    );
    if (eventError || typeof eventRemoved !== "number") {
      throw new PlayerDataError("Không thể dọn khóa idempotency sự kiện hết hạn.", 503, {
        cause: eventError ?? undefined,
      });
    }
    return (
      saveRemoved +
      lootRemoved +
      tradeRemoved +
      guildRemoved +
      vaultRemoved +
      mailboxRemoved +
      attendanceRemoved +
      eventRemoved
    );
  }

  // ==========================================================================
  // Mailbox & Reward Delivery (Supabase PostgreSQL)
  // ==========================================================================

  async listMailbox(userId: string, limit = MAIL_MAX_MESSAGES): Promise<MailboxMessage[]> {
    const { data, error } = await this.client
      .from("mailbox_messages")
      .select("*")
      .eq("recipient_user_id", userId)
      .is("deleted_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(Math.min(MAIL_MAX_MESSAGES, Math.max(1, limit)));
    if (error) {
      throw new PlayerDataError("Không thể tải hộp thư người chơi.", 503, { cause: error });
    }
    return (data ?? []).map((row) => mailFromRow(row as Record<string, unknown>));
  }

  async getMailById(userId: string, mailId: string): Promise<MailboxMessage | null> {
    const { data, error } = await this.client
      .from("mailbox_messages")
      .select("*")
      .eq("id", mailId)
      .eq("recipient_user_id", userId)
      .is("deleted_at", null)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể tải chi tiết thư.", 503, { cause: error });
    }
    return data ? mailFromRow(data as Record<string, unknown>) : null;
  }

  async deliverMail(input: DeliverMailInput): Promise<{ mail: MailboxMessage; duplicate: boolean }> {
    if (input.sourceRef) {
      const { data: existing } = await this.client
        .from("mailbox_messages")
        .select("*")
        .eq("recipient_user_id", input.recipientUserId)
        .eq("source_type", input.sourceType)
        .eq("source_ref", input.sourceRef)
        .maybeSingle();
      if (existing) {
        return { mail: mailFromRow(existing as Record<string, unknown>), duplicate: true };
      }
    }
    const { data, error } = await this.client
      .from("mailbox_messages")
      .insert({
        recipient_user_id: input.recipientUserId,
        sender_user_id: input.senderUserId ?? null,
        sender_name: input.senderName,
        mail_type: input.mailType,
        subject: input.subject,
        body: input.body,
        attachments: input.attachments,
        source_type: input.sourceType,
        source_ref: input.sourceRef ?? null,
        expires_at: input.expiresAt,
      })
      .select("*")
      .single();
    if (error) {
      if (error.code === "23505" && input.sourceRef) {
        const { data: existing } = await this.client
          .from("mailbox_messages")
          .select("*")
          .eq("recipient_user_id", input.recipientUserId)
          .eq("source_type", input.sourceType)
          .eq("source_ref", input.sourceRef)
          .maybeSingle();
        if (existing) {
          return { mail: mailFromRow(existing as Record<string, unknown>), duplicate: true };
        }
      }
      throw new PlayerDataError("Không thể gửi thư vào hòm thư.", 503, { cause: error });
    }
    return { mail: mailFromRow(data as Record<string, unknown>), duplicate: false };
  }

  async markMailRead(userId: string, mailId: string): Promise<MailboxMessage | null> {
    const nowIso = new Date().toISOString();
    const { data, error } = await this.client
      .from("mailbox_messages")
      .update({ is_read: true, read_at: nowIso })
      .eq("id", mailId)
      .eq("recipient_user_id", userId)
      .is("deleted_at", null)
      .select("*")
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể cập nhật trạng thái đã đọc.", 503, { cause: error });
    }
    return data ? mailFromRow(data as Record<string, unknown>) : null;
  }

  async deleteMail(userId: string, mailId: string): Promise<boolean> {
    const mail = await this.getMailById(userId, mailId);
    if (!mail) return false;
    const hasUnclaimed = !mail.claimedAt && mail.attachments.some((a) => !a.claimed);
    if (hasUnclaimed) {
      throw new PlayerDataError("Không thể xóa thư vẫn còn phần thưởng chưa nhận.", 409);
    }
    const { error } = await this.client
      .from("mailbox_messages")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", mailId)
      .eq("recipient_user_id", userId)
      .is("deleted_at", null);
    if (error) {
      throw new PlayerDataError("Không thể xóa thư.", 503, { cause: error });
    }
    return true;
  }

  async deleteReadClaimedMails(userId: string): Promise<number> {
    const mails = await this.listMailbox(userId, MAIL_MAX_MESSAGES);
    const deletableIds = mails
      .filter((m) => m.isRead && (Boolean(m.claimedAt) || m.attachments.every((a) => a.claimed)))
      .map((m) => m.id);
    if (deletableIds.length === 0) return 0;
    const { error } = await this.client
      .from("mailbox_messages")
      .update({ deleted_at: new Date().toISOString() })
      .eq("recipient_user_id", userId)
      .in("id", deletableIds);
    if (error) {
      throw new PlayerDataError("Không thể xóa danh sách thư đã đọc.", 503, { cause: error });
    }
    return deletableIds.length;
  }

  async claimMailTransaction(input: ClaimMailTxInput): Promise<MailboxClaimResponse> {
    const { data, error } = await this.client.rpc("claim_mailbox_reward_tx", {
      p_user_id: input.userId,
      p_mail_id: input.mailId,
      p_idempotency_key: input.idempotencyKey,
      p_new_save_json: input.newSave,
      p_expected_save_version: input.expectedSaveVersion,
      p_updated_attachments: input.updatedAttachments,
      p_claimed_attachments: input.claimedAttachments,
      p_remaining_attachments: input.remainingAttachments,
      p_status: input.status,
      p_mark_fully_claimed: input.markFullyClaimed,
    });
    if (error) {
      if (error.message.includes("mail_not_found")) {
        throw new PlayerDataError("Không tìm thấy thư hoặc bạn không có quyền sở hữu.", 404, { cause: error });
      }
      if (error.message.includes("mail_expired")) {
        throw new PlayerDataError("Thư đã hết hạn nhận thưởng.", 410, { cause: error });
      }
      if (error.message.includes("mail_already_claimed")) {
        throw new PlayerDataError("Phần thưởng trong thư này đã được nhận.", 409, { cause: error });
      }
      if (error.message.includes("save_conflict")) {
        throw new PlayerDataError("Save cloud đang đồng bộ ở phiên khác, hãy thử nhận lại.", 409, { cause: error });
      }
      if (error.message.includes("idempotency_key_reused")) {
        throw new PlayerDataError("Idempotency-Key đã được sử dụng cho thư khác.", 409, { cause: error });
      }
      throw new PlayerDataError("Không thể nhận thưởng từ hòm thư.", 503, { cause: error });
    }
    if (!isRecord(data) || !isRecord(data.mail) || !isRecord(data.save_json)) {
      throw new PlayerDataError("Phản hồi nhận thưởng từ cơ sở dữ liệu không hợp lệ.", 502);
    }
    const save = sanitizeSaveData(data.save_json);
    if (!save) throw new PlayerDataError("Save sau nhận thưởng không hợp lệ.", 502);
    return {
      mail: mailFromRow(data.mail),
      status: data.status === "partial_inventory_full" ? "partial_inventory_full" : "claimed",
      claimedAttachments: Array.isArray(data.claimed_attachments)
        ? (data.claimed_attachments as MailAttachment[])
        : [],
      remainingAttachments: Array.isArray(data.remaining_attachments)
        ? (data.remaining_attachments as MailAttachment[])
        : [],
      save,
      version: typeof data.version === "number" ? data.version : 1,
      updatedAt: typeof data.updated_at === "string" ? data.updated_at : new Date().toISOString(),
      replayed: data.replayed === true,
    };
  }

  async listMailboxClaimLogs(userId: string, limit = 50): Promise<MailboxClaimLogEntry[]> {
    const { data, error } = await this.client
      .from("mailbox_claim_logs")
      .select("id, mail_id, user_id, idempotency_key, claimed_attachments, remaining_attachments, status, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(Math.min(100, Math.max(1, limit)));
    if (error) {
      throw new PlayerDataError("Không thể tải lịch sử nhận thưởng.", 503, { cause: error });
    }
    return (data ?? []).map((row) => ({
      id: String(row.id),
      mailId: String(row.mail_id),
      userId: String(row.user_id),
      idempotencyKey: String(row.idempotency_key),
      claimedAttachments: Array.isArray(row.claimed_attachments) ? (row.claimed_attachments as MailAttachment[]) : [],
      remainingAttachments: Array.isArray(row.remaining_attachments)
        ? (row.remaining_attachments as MailAttachment[])
        : [],
      status: row.status === "partial_inventory_full" ? "partial_inventory_full" : "claimed",
      createdAt: String(row.created_at),
    }));
  }

  async listRecentMailDeliveries(limit = 100): Promise<MailboxMessage[]> {
    const { data, error } = await this.client
      .from("mailbox_messages")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(Math.min(200, Math.max(1, limit)));
    if (error) {
      throw new PlayerDataError("Không thể tải lịch sử gửi quà.", 503, { cause: error });
    }
    return (data ?? []).map((row) => mailFromRow(row as Record<string, unknown>));
  }

  async cleanupExpiredMailboxMessages(): Promise<number> {
    const { data, error } = await this.client.rpc("cleanup_expired_mailbox_messages");
    if (error || typeof data !== "number") {
      throw new PlayerDataError("Không thể dọn thư hết hạn.", 503, { cause: error ?? undefined });
    }
    return data;
  }

  // ==========================================================================
  // Admin RBAC, Bans, Player Management, Items, Audit & Monitoring
  // ==========================================================================

  async getUserRole(userId: string): Promise<StaffRole> {
    const { data, error } = await this.client
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể kiểm tra phân quyền người dùng.", 503, { cause: error });
    }
    if (data?.role === "super_admin" || data?.role === "admin" || data?.role === "moderator") return data.role;
    return "player";
  }

  async setUserRole(userId: string, role: StaffRole, grantedBy: string | null): Promise<StaffRole> {
    const { error } = await this.client
      .from("user_roles")
      .upsert(
        { user_id: userId, role, granted_by: grantedBy, updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      );
    if (error) {
      throw new PlayerDataError("Không thể cập nhật phân quyền người dùng.", 503, { cause: error });
    }
    return role;
  }

  async getActiveBan(userId: string): Promise<PlayerBanRecord | null> {
    const { data, error } = await this.client
      .from("player_bans")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể kiểm tra trạng thái cấm tài khoản.", 503, { cause: error });
    }
    if (!data) return null;
    const ban = banFromRow(data as Record<string, unknown>);
    return isBanCurrentlyActive(ban) ? ban : null;
  }

  async setPlayerBan(
    userId: string,
    bannedBy: string | null,
    reason: string,
    expiresAt: string | null
  ): Promise<PlayerBanRecord> {
    const nowIso = new Date().toISOString();
    const { data, error } = await this.client
      .from("player_bans")
      .upsert(
        {
          user_id: userId,
          banned_by: bannedBy,
          reason,
          expires_at: expiresAt,
          active: true,
          updated_at: nowIso,
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();
    if (error) {
      throw new PlayerDataError("Không thể khóa tài khoản người chơi.", 503, { cause: error });
    }
    return banFromRow(data as Record<string, unknown>);
  }

  async unbanPlayer(userId: string): Promise<boolean> {
    const { error } = await this.client
      .from("player_bans")
      .update({ active: false, updated_at: new Date().toISOString() })
      .eq("user_id", userId);
    if (error) {
      throw new PlayerDataError("Không thể mở khóa tài khoản người chơi.", 503, { cause: error });
    }
    return true;
  }

  async listAllPlayerProfiles(query?: string): Promise<PlayerProfileSummary[]> {
    const [profilesRes, savesRes, rolesRes, bansRes, mutesRes] = await Promise.all([
      this.client.from("profiles").select("id, username, created_at").order("created_at", { ascending: false }).limit(500),
      this.client.from("player_saves").select("user_id, save_json, version, updated_at").eq("character_slot", 1),
      this.client.from("user_roles").select("user_id, role"),
      this.client.from("player_bans").select("*").eq("active", true),
      this.client.from("chat_mutes").select("user_id, expires_at"),
    ]);
    if (profilesRes.error) {
      throw new PlayerDataError("Không thể tải danh sách người chơi.", 503, { cause: profilesRes.error });
    }
    const saveMap = new Map<string, { save: SaveDataV2 | null; version: number; updatedAt: string | null }>();
    for (const row of savesRes.data ?? []) {
      const sanitized = isRecord(row.save_json) ? sanitizeSaveData(row.save_json) : null;
      saveMap.set(String(row.user_id), {
        save: sanitized,
        version: typeof row.version === "number" ? row.version : 0,
        updatedAt: typeof row.updated_at === "string" ? row.updated_at : null,
      });
    }
    const roleMap = new Map<string, StaffRole>();
    for (const row of rolesRes.data ?? []) {
      if (row.role === "super_admin" || row.role === "admin" || row.role === "moderator") {
        roleMap.set(String(row.user_id), row.role);
      }
    }
    const banMap = new Map<string, PlayerBanRecord>();
    for (const row of bansRes.data ?? []) {
      const ban = banFromRow(row as Record<string, unknown>);
      if (isBanCurrentlyActive(ban)) banMap.set(ban.userId, ban);
    }
    const muteMap = new Map<string, number>();
    const now = Date.now();
    for (const row of mutesRes.data ?? []) {
      const exp = typeof row.expires_at === "string" ? Date.parse(row.expires_at) : 0;
      if (Number.isFinite(exp) && exp > now) muteMap.set(String(row.user_id), exp);
    }
    const q = (query ?? "").trim().toLowerCase();
    const list: PlayerProfileSummary[] = [];
    for (const p of profilesRes.data ?? []) {
      const userId = String(p.id);
      const username = String(p.username);
      if (q && !username.toLowerCase().includes(q) && !userId.toLowerCase().includes(q)) continue;
      const sv = saveMap.get(userId);
      list.push({
        userId,
        username,
        createdAt: String(p.created_at ?? new Date().toISOString()),
        role: roleMap.get(userId) ?? "player",
        save: sv?.save ?? null,
        saveVersion: sv?.version ?? 0,
        lastSavedAt: sv?.updatedAt ?? null,
        ban: banMap.get(userId) ?? null,
        mutedUntil: muteMap.get(userId) ?? 0,
      });
    }
    return list;
  }

  async listItemOverrides(): Promise<ItemCatalogOverride[]> {
    const { data, error } = await this.client.from("item_catalog_overrides").select("*");
    if (error) {
      throw new PlayerDataError("Không thể tải cấu hình vật phẩm.", 503, { cause: error });
    }
    return (data ?? []).map((row) => ({
      itemId: String(row.item_id),
      enabled: row.enabled !== false,
      buyPrice: typeof row.buy_price === "number" ? row.buy_price : null,
      sellPrice: typeof row.sell_price === "number" ? row.sell_price : null,
      tradable: row.tradable !== false,
      notes: typeof row.notes === "string" ? row.notes : "",
      updatedBy: typeof row.updated_by === "string" ? row.updated_by : null,
      updatedAt: String(row.updated_at ?? new Date().toISOString()),
    }));
  }

  async upsertItemOverride(
    itemId: string,
    patch: Partial<Pick<ItemCatalogOverride, "enabled" | "buyPrice" | "sellPrice" | "tradable" | "notes">>,
    updatedBy: string | null
  ): Promise<ItemCatalogOverride> {
    const existing = (await this.listItemOverrides()).find((o) => o.itemId === itemId);
    const next = {
      item_id: itemId,
      enabled: patch.enabled ?? existing?.enabled ?? true,
      buy_price: patch.buyPrice !== undefined ? patch.buyPrice : existing?.buyPrice ?? null,
      sell_price: patch.sellPrice !== undefined ? patch.sellPrice : existing?.sellPrice ?? null,
      tradable: patch.tradable ?? existing?.tradable ?? true,
      notes: patch.notes !== undefined ? patch.notes : existing?.notes ?? "",
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await this.client
      .from("item_catalog_overrides")
      .upsert(next, { onConflict: "item_id" })
      .select("*")
      .single();
    if (error) {
      throw new PlayerDataError("Không thể lưu cấu hình vật phẩm.", 503, { cause: error });
    }
    return {
      itemId: String(data.item_id),
      enabled: data.enabled !== false,
      buyPrice: typeof data.buy_price === "number" ? data.buy_price : null,
      sellPrice: typeof data.sell_price === "number" ? data.sell_price : null,
      tradable: data.tradable !== false,
      notes: typeof data.notes === "string" ? data.notes : "",
      updatedBy: typeof data.updated_by === "string" ? data.updated_by : null,
      updatedAt: String(data.updated_at),
    };
  }

  async recordItemAuditLog(input: ItemAuditInput): Promise<void> {
    const { error } = await this.client.from("item_audit_logs").insert({
      target_user_id: input.targetUserId,
      actor_user_id: input.actorUserId ?? null,
      action: input.action,
      item_id: input.itemId ?? null,
      qty_delta: input.qtyDelta ?? 0,
      gold_delta: input.goldDelta ?? 0,
      source: input.source,
      metadata: input.metadata ?? {},
    });
    if (error) {
      console.warn("Could not write item_audit_logs:", error.message);
    }
  }

  async listItemAuditLogs(filter?: {
    userId?: string;
    itemId?: string;
    limit?: number;
  }): Promise<ItemAuditLogEntry[]> {
    let query = this.client
      .from("item_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(Math.min(200, Math.max(1, filter?.limit ?? 80)));
    if (filter?.userId) query = query.eq("target_user_id", filter.userId);
    if (filter?.itemId) query = query.eq("item_id", filter.itemId);
    const { data, error } = await query;
    if (error) {
      throw new PlayerDataError("Không thể tải lịch sử thay đổi vật phẩm.", 503, { cause: error });
    }
    return (data ?? []).map((row) => ({
      id: String(row.id),
      targetUserId: String(row.target_user_id),
      actorUserId: typeof row.actor_user_id === "string" ? row.actor_user_id : null,
      action: String(row.action),
      itemId: typeof row.item_id === "string" ? row.item_id : null,
      qtyDelta: typeof row.qty_delta === "number" ? row.qty_delta : 0,
      goldDelta: typeof row.gold_delta === "number" ? row.gold_delta : 0,
      source: String(row.source ?? "system"),
      metadata: isRecord(row.metadata) ? row.metadata : {},
      createdAt: String(row.created_at),
    }));
  }

  async recordAdminAuditLog(input: AdminAuditInput): Promise<void> {
    const { error } = await this.client.from("admin_audit_logs").insert({
      actor_user_id: input.actorUserId,
      actor_username: input.actorUsername,
      actor_role: input.actorRole,
      action: input.action,
      target_type: input.targetType,
      target_id: input.targetId ?? null,
      details: input.details ?? {},
      ip_address: input.ipAddress ?? null,
    });
    if (error) {
      console.warn("Could not write admin_audit_logs:", error.message);
    }
  }

  async listAdminAuditLogs(filter?: {
    action?: string;
    actor?: string;
    limit?: number;
  }): Promise<AdminAuditLogEntry[]> {
    let query = this.client
      .from("admin_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(Math.min(200, Math.max(1, filter?.limit ?? 100)));
    if (filter?.action) query = query.eq("action", filter.action);
    if (filter?.actor) query = query.ilike("actor_username", `%${filter.actor}%`);
    const { data, error } = await query;
    if (error) {
      throw new PlayerDataError("Không thể tải nhật ký kiểm toán quản trị.", 503, { cause: error });
    }
    return (data ?? []).map((row) => ({
      id: String(row.id),
      actorUserId: typeof row.actor_user_id === "string" ? row.actor_user_id : null,
      actorUsername: String(row.actor_username),
      actorRole: String(row.actor_role) as AdminAuditLogEntry["actorRole"],
      action: String(row.action),
      targetType: String(row.target_type),
      targetId: typeof row.target_id === "string" ? row.target_id : null,
      details: isRecord(row.details) ? row.details : {},
      ipAddress: typeof row.ip_address === "string" ? row.ip_address : null,
      createdAt: String(row.created_at),
    }));
  }

  async recordSystemEvent(input: SystemEventInput): Promise<void> {
    const { error } = await this.client.from("system_events").insert({
      severity: input.severity,
      category: input.category,
      message: input.message.slice(0, 500),
      user_id: input.userId ?? null,
      metadata: input.metadata ?? {},
    });
    if (error) {
      console.warn("Could not write system_events:", error.message);
    }
  }

  async listSystemEvents(filter?: { category?: string; limit?: number }): Promise<SystemEventRecord[]> {
    let query = this.client
      .from("system_events")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(Math.min(200, Math.max(1, filter?.limit ?? 80)));
    if (filter?.category) query = query.eq("category", filter.category);
    const { data, error } = await query;
    if (error) {
      throw new PlayerDataError("Không thể tải sự kiện hệ thống.", 503, { cause: error });
    }
    return (data ?? []).map((row) => ({
      id: String(row.id),
      severity: String(row.severity) as SystemEventRecord["severity"],
      category: String(row.category) as SystemEventRecord["category"],
      message: String(row.message),
      userId: typeof row.user_id === "string" ? row.user_id : null,
      metadata: isRecord(row.metadata) ? row.metadata : {},
      createdAt: String(row.created_at),
    }));
  }

  async countOpenReports(): Promise<number> {
    const { count, error } = await this.client
      .from("chat_reports")
      .select("id", { count: "exact", head: true })
      .eq("status", "open");
    if (error) return 0;
    return count ?? 0;
  }

  async pingDatabase(): Promise<{ ok: boolean; latencyMs: number }> {
    const started = Date.now();
    const { error } = await this.client.from("app_settings").select("key").limit(1);
    return { ok: !error, latencyMs: Date.now() - started };
  }

  // ==========================================================================
  // OAuth2 Super Admin Identities & Independent Cross-Device Sessions
  // ==========================================================================

  private adminSessionFromRow(row: Record<string, unknown>): AdminSessionInfo {
    return {
      id: String(row.id ?? ""),
      providerUserId: Number(row.provider_user_id ?? row.github_user_id ?? 0),
      providerLogin: String(row.provider_login ?? row.github_login ?? ""),
      displayName: String(row.display_name ?? ""),
      role: "super_admin",
      deviceLabel: String(row.device_label ?? "Unknown Device"),
      ipAddress: typeof row.ip_address === "string" ? row.ip_address : null,
      createdAt: String(row.created_at ?? new Date().toISOString()),
      lastSeenAt: String(row.last_seen_at ?? new Date().toISOString()),
      expiresAt: String(row.expires_at ?? new Date().toISOString()),
      revokedAt: typeof row.revoked_at === "string" ? row.revoked_at : null,
    };
  }

  async getConfirmedSuperAdminLogin(providerUserId: number): Promise<string | null> {
    const { data, error } = await this.client
      .from("super_admin_identities")
      .select("confirmed_github_login")
      .eq("github_user_id", providerUserId)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể kiểm tra danh tính Super Admin.", 503, { cause: error });
    }
    return typeof data?.confirmed_github_login === "string" ? data.confirmed_github_login : null;
  }

  async confirmSuperAdminIdentity(providerUserId: number, providerLogin: string): Promise<void> {
    const nowIso = new Date().toISOString();
    const { error } = await this.client
      .from("super_admin_identities")
      .update({
        confirmed_github_login: providerLogin,
        confirmed_at: nowIso,
        updated_at: nowIso,
      })
      .eq("github_user_id", providerUserId);
    if (error) {
      throw new PlayerDataError("Không thể xác nhận liên kết tài khoản cho Super Admin.", 503, { cause: error });
    }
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
    const { data, error } = await this.client
      .from("admin_sessions")
      .insert({
        id: input.id,
        token_hash: input.tokenHash,
        github_user_id: input.providerUserId,
        github_login: input.providerLogin,
        display_name: input.displayName,
        role: input.role,
        device_label: input.deviceLabel,
        ip_address: input.ipAddress,
        created_at: nowIso,
        last_seen_at: nowIso,
        expires_at: input.expiresAt,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new PlayerDataError("Không thể khởi tạo phiên quản trị mới.", 503, { cause: error ?? undefined });
    }
    await this.client
      .from("super_admin_identities")
      .update({ last_login_at: nowIso, updated_at: nowIso })
      .eq("github_user_id", input.providerUserId);
    return this.adminSessionFromRow(data as Record<string, unknown>);
  }

  async getAdminSessionByTokenHash(tokenHash: string): Promise<AdminSessionInfo | null> {
    const { data, error } = await this.client
      .from("admin_sessions")
      .select("*")
      .eq("token_hash", tokenHash)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể xác thực phiên quản trị.", 503, { cause: error });
    }
    if (!data) return null;
    return this.adminSessionFromRow(data as Record<string, unknown>);
  }

  async touchAdminSession(sessionId: string): Promise<void> {
    await this.client
      .from("admin_sessions")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", sessionId)
      .is("revoked_at", null);
  }

  async revokeAdminSession(sessionId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from("admin_sessions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", sessionId)
      .is("revoked_at", null)
      .select("id");
    if (error) {
      throw new PlayerDataError("Không thể thu hồi phiên quản trị.", 503, { cause: error });
    }
    return Array.isArray(data) && data.length > 0;
  }

  async listActiveAdminSessions(): Promise<AdminSessionInfo[]> {
    const nowIso = new Date().toISOString();
    const { data, error } = await this.client
      .from("admin_sessions")
      .select("*")
      .is("revoked_at", null)
      .gt("expires_at", nowIso)
      .order("last_seen_at", { ascending: false })
      .limit(100);
    if (error) {
      throw new PlayerDataError("Không thể tải danh sách phiên quản trị đang hoạt động.", 503, { cause: error });
    }
    return (data ?? []).map((row) => this.adminSessionFromRow(row as Record<string, unknown>));
  }

  async cleanupExpiredAdminSessions(): Promise<number> {
    const { data, error } = await this.client.rpc("cleanup_expired_admin_sessions");
    if (error || typeof data !== "number") {
      throw new PlayerDataError("Không thể dọn phiên quản trị hết hạn.", 503, { cause: error ?? undefined });
    }
    return data;
  }
}
