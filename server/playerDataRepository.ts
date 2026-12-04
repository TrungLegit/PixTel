import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { LootSourceKind, MapId, RolledDrop, SaveDataV2 } from "../src/data/types";
import { sanitizeSaveData } from "../src/systems/saveSystem";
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

export interface SocialContact {
  userId: string;
  username: string;
}

export interface PlayerSocialData {
  friends: SocialContact[];
  blocked: SocialContact[];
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

export interface PlayerDataRepository {
  getUsername(userId: string): Promise<string | null>;
  /** Sanitized public leaderboard summary (no userId, email, tokens, or raw saves). */
  getPublicPlayerLeaderboard?(limit: number): Promise<PublicLeaderboardPlayerEntry[]>;
  /** Authoritative account creation timestamp (profiles.created_at) for LiveOps eligibility gates. */
  getAccountCreatedAt?(userId: string): Promise<string | null>;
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
  getTradeStore?(): TradeStore | null;
  getGuildStore?(): GuildStore | null;
  getGuildVaultMissionStore?(): GuildVaultAndMissionBackend | null;
  getMailboxStore?(): MailboxStore | null;
  getAttendanceStore?(): AttendanceStore | null;
  getEventStore?(): EventStore | null;
  getGiftCodeStore?(): GiftCodeStore | null;
}

export interface AccountVerifier {
  getUserId(accessToken: string): Promise<string | null>;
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

export class SupabasePlayerDataRepository implements SupabasePlayerData {
  constructor(private readonly client: SupabaseClient) {}

  static fromEnvironment(): SupabasePlayerDataRepository | null {
    const url = process.env.SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url && !serviceKey) return null;
    if (!url || !serviceKey) {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must both be configured.");
    }
    return new SupabasePlayerDataRepository(
      createClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    );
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
      const classId = typeof playerObj?.classId === "string" ? playerObj.classId : "prism_knight";
      const bossesRaw = (saveObj as { world?: { bossesDefeated?: unknown } })?.world?.bossesDefeated;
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

  private async findSocialContact(username: string): Promise<SocialContact> {
    const { data, error } = await this.client
      .from("profiles")
      .select("id, username")
      .ilike("username", username)
      .maybeSingle();
    if (error) {
      throw new PlayerDataError("Không thể tìm tài khoản người chơi.", 503, { cause: error });
    }
    if (typeof data?.id !== "string" || typeof data.username !== "string") {
      throw new PlayerDataError("Không tìm thấy người chơi.", 404);
    }
    return { userId: data.id, username: data.username };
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
}
