import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SaveDataV2 } from "../src/data/types";
import { sanitizeSaveData } from "../src/systems/saveSystem";

export interface PlayerSaveRecord {
  save: SaveDataV2;
  version: number;
  updatedAt: string;
}

export interface SocialContact {
  userId: string;
  username: string;
}

export interface PlayerSocialData {
  friends: SocialContact[];
  blocked: SocialContact[];
}

export interface PlayerDataRepository {
  getUsername(userId: string): Promise<string | null>;
  isUsernameAvailable?(username: string): Promise<boolean>;
  getSave(userId: string, characterSlot: number): Promise<PlayerSaveRecord | null>;
  putSave(
    userId: string,
    characterSlot: number,
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<PlayerSaveRecord>;
  cleanupExpiredIdempotencyKeys(): Promise<number>;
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
}

export interface AccountVerifier {
  getUserId(accessToken: string): Promise<string | null>;
}

export interface SupabasePlayerData extends PlayerDataRepository, AccountVerifier {}

export class PlayerDataError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "PlayerDataError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

  async isUsernameAvailable(username: string): Promise<boolean> {
    const escaped = username.replace(/[\\%_]/g, "\\$&");
    const { data, error } = await this.client
      .from("profiles")
      .select("username")
      .ilike("username", escaped)
      .limit(10);
    if (error) {
      throw new PlayerDataError("Không thể kiểm tra tên người chơi.", 503, { cause: error });
    }
    const lower = username.toLowerCase();
    const conflict = (data ?? []).some(
      (row) => typeof row.username === "string" && row.username.toLowerCase() === lower
    );
    return !conflict;
  }

  private async findSocialContact(username: string): Promise<SocialContact> {
    const escaped = username.replace(/[\\%_]/g, "\\$&");
    const { data, error } = await this.client
      .from("profiles")
      .select("id, username")
      .ilike("username", escaped)
      .limit(10);
    if (error) {
      throw new PlayerDataError("Không thể tìm tài khoản người chơi.", 503, { cause: error });
    }
    const lower = username.toLowerCase();
    const match = (data ?? []).find(
      (row) => typeof row.id === "string" && typeof row.username === "string" && row.username.toLowerCase() === lower
    );
    if (!match || typeof match.id !== "string" || typeof match.username !== "string") {
      throw new PlayerDataError("Không tìm thấy người chơi.", 404);
    }
    return { userId: match.id, username: match.username };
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

  async cleanupExpiredIdempotencyKeys(): Promise<number> {
    const { data, error } = await this.client.rpc("cleanup_expired_save_idempotency_keys");
    if (error || typeof data !== "number") {
      throw new PlayerDataError("Không thể dọn khóa idempotency hết hạn.", 503, { cause: error ?? undefined });
    }
    return data;
  }
}
