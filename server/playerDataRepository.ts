import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ITEMS } from "../src/data/items";
import type {
  AllocatedStats,
  CanonicalElement,
  ClassId,
  EquipSlot,
  InfusableElement,
  ItemInstance,
  MapId,
  QuestProgress,
  SaveDataV2,
  StatBonus,
} from "../src/data/types";
import type {
  AuthoritativeCharacterSnapshot,
  AuthoritativeProfile,
  AuthoritativeProgress,
} from "../src/net/protocol";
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

export interface AuthoritativeDirtyFlags {
  profile: boolean;
  inventory: boolean;
  progress: boolean;
}

export interface PlayerReportContext {
  shardId?: string;
  mapId?: string;
  instanceId?: string;
}

export interface PlayerDataRepository {
  getUsername(userId: string): Promise<string | null>;
  setUsername?(userId: string, username: string): Promise<string>;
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
  createChatReport?(
    reporterId: string,
    username: string,
    reason: string,
    context?: PlayerReportContext
  ): Promise<void>;
  getActiveChatMute?(userId: string): Promise<{ expiresAt: number; reason: string } | null>;
  setChatMute?(username: string, expiresAt: number, reason: string): Promise<SocialContact>;
  loadAuthoritativeCharacter?(userId: string): Promise<AuthoritativeCharacterSnapshot | null>;
  flushAuthoritativeCharacter?(
    snapshot: AuthoritativeCharacterSnapshot,
    dirty: AuthoritativeDirtyFlags
  ): Promise<void>;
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

  async setUsername(userId: string, username: string): Promise<string> {
    const clean = username.trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(clean)) {
      throw new PlayerDataError("Tên hiển thị phải dài 3–20 ký tự, chỉ gồm chữ, số hoặc _.", 400);
    }
    const { error: legacyErr } = await this.client
      .from("profiles")
      .insert({ id: userId, username: clean });
    if (legacyErr) {
      if (legacyErr.code === "23505") {
        throw new PlayerDataError("Tên người chơi này đã được sử dụng.", 409);
      }
      throw new PlayerDataError("Không thể lưu tên người chơi.", 503, { cause: legacyErr });
    }

    const { error: profErr } = await this.client
      .from("player_profiles")
      .upsert({ user_id: userId, username: clean }, { onConflict: "user_id" });
    if (profErr) {
      if (profErr.code === "23505") {
        throw new PlayerDataError("Tên người chơi này đã được sử dụng.", 409);
      }
      throw new PlayerDataError("Không thể tạo hồ sơ người chơi.", 503, { cause: profErr });
    }

    await this.client
      .from("player_progress")
      .upsert({ user_id: userId }, { onConflict: "user_id" });

    return clean;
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
      .from("social_relations")
      .select("target_id, relation")
      .eq("user_id", userId);
    if (error) {
      throw new PlayerDataError("Không thể tải danh sách xã hội.", 503, { cause: error });
    }
    const rows = Array.isArray(data) ? data : [];
    const targetIds = [...new Set(rows.flatMap((row) =>
      typeof row.target_id === "string" ? [row.target_id] : []
    ))];
    if (targetIds.length === 0) return { friends: [], blocked: [] };
    const { data: profiles, error: profileError } = await this.client
      .from("player_profiles")
      .select("user_id, username")
      .in("user_id", targetIds);
    if (profileError) {
      throw new PlayerDataError("Không thể tải tên người chơi trong danh sách.", 503, { cause: profileError });
    }
    const contacts = new Map<string, SocialContact>();
    for (const profile of profiles ?? []) {
      if (typeof profile.user_id === "string" && typeof profile.username === "string") {
        contacts.set(profile.user_id, { userId: profile.user_id, username: profile.username });
      }
    }
    const friends: SocialContact[] = [];
    const blocked: SocialContact[] = [];
    for (const row of rows) {
      if (typeof row.target_id !== "string") continue;
      const contact = contacts.get(row.target_id);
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
    const query = this.client.from("social_relations");
    const result = enabled
      ? await query.upsert(
          { user_id: userId, target_id: contact.userId, relation },
          { onConflict: "user_id,target_id,relation" }
        )
      : await query
          .delete()
          .eq("user_id", userId)
          .eq("target_id", contact.userId)
          .eq("relation", relation);
    if (result.error) {
      throw new PlayerDataError("Không thể cập nhật danh sách xã hội.", 503, { cause: result.error });
    }
    return contact;
  }

  async createChatReport(
    reporterId: string,
    username: string,
    reason: string,
    context?: PlayerReportContext
  ): Promise<void> {
    const contact = await this.findSocialContact(username);
    if (contact.userId === reporterId) {
      throw new PlayerDataError("Không thể báo cáo chính mình.", 400);
    }
    const { error } = await this.client.from("player_reports").insert({
      reporter_id: reporterId,
      target_id: contact.userId,
      reason,
      shard_id: context?.shardId ?? "unknown",
      map_id: context?.mapId ?? "town",
      instance_id: context?.instanceId ?? "",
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

  async loadAuthoritativeCharacter(userId: string): Promise<AuthoritativeCharacterSnapshot | null> {
    const { data: profileRow, error: profileErr } = await this.client
      .from("player_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (profileErr) {
      throw new PlayerDataError("Không thể tải hồ sơ nhân vật.", 503, { cause: profileErr });
    }

    if (!profileRow) {
      const username = await this.getUsername(userId);
      if (!username) return null;
      const legacy = await this.getSave(userId, 1);
      const seeded = snapshotFromLegacySave(userId, username, legacy?.save ?? null);
      await this.flushAuthoritativeCharacter(seeded, {
        profile: true,
        inventory: seeded.bag.length > 0 || seeded.stash.length > 0 || Object.keys(seeded.equipment).length > 0,
        progress: true,
      });
      return seeded;
    }

    const [{ data: invRows, error: invErr }, { data: progRow, error: progErr }] = await Promise.all([
      this.client.from("player_inventories").select("*").eq("user_id", userId),
      this.client.from("player_progress").select("*").eq("user_id", userId).maybeSingle(),
    ]);
    if (invErr) {
      throw new PlayerDataError("Không thể tải túi đồ nhân vật.", 503, { cause: invErr });
    }
    if (progErr) {
      throw new PlayerDataError("Không thể tải tiến độ nhân vật.", 503, { cause: progErr });
    }

    const allocatedRaw = isRecord(profileRow.allocated_stats) ? profileRow.allocated_stats : {};
    const profile: AuthoritativeProfile = {
      userId,
      username: typeof profileRow.username === "string" ? profileRow.username : "Lữ Khách",
      activeClass: (typeof profileRow.active_class === "string" ? profileRow.active_class : "prism_knight") as ClassId,
      level: typeof profileRow.level === "number" ? profileRow.level : 1,
      xp: typeof profileRow.xp === "number" ? profileRow.xp : 0,
      xpNext: typeof profileRow.xp_next === "number" ? profileRow.xp_next : 100,
      gold: typeof profileRow.gold === "number" ? profileRow.gold : 0,
      hp: typeof profileRow.hp === "number" ? profileRow.hp : 120,
      statPoints: typeof profileRow.stat_points === "number" ? profileRow.stat_points : 0,
      allocatedStats: {
        str: typeof allocatedRaw.str === "number" ? allocatedRaw.str : 0,
        vit: typeof allocatedRaw.vit === "number" ? allocatedRaw.vit : 0,
        agi: typeof allocatedRaw.agi === "number" ? allocatedRaw.agi : 0,
        crt: typeof allocatedRaw.crt === "number" ? allocatedRaw.crt : 0,
      },
      respawnWaypointId: typeof profileRow.respawn_waypoint_id === "string"
        ? profileRow.respawn_waypoint_id
        : "wp_town",
      lastMapId: (typeof profileRow.last_map_id === "string" ? profileRow.last_map_id : "town") as MapId,
      lastX: typeof profileRow.last_x === "number" ? profileRow.last_x : 0,
      lastY: typeof profileRow.last_y === "number" ? profileRow.last_y : 0,
      updatedAt: typeof profileRow.updated_at === "string" ? profileRow.updated_at : new Date().toISOString(),
    };

    const equipment: Partial<Record<EquipSlot, ItemInstance>> = {};
    const bag: ItemInstance[] = [];
    const stash: ItemInstance[] = [];
    for (const row of invRows ?? []) {
      if (!isRecord(row) || typeof row.item_uid !== "string" || typeof row.def_id !== "string") continue;
      const item: ItemInstance = {
        uid: row.item_uid,
        defId: row.def_id,
        qty: typeof row.qty === "number" ? row.qty : 1,
        enhanceLevel: typeof row.enhance_level === "number" ? row.enhance_level : 0,
        ...(typeof row.pity_bonus === "number" && row.pity_bonus > 0 ? { pityBonus: row.pity_bonus } : {}),
        ...(typeof row.infused_element === "string" ? { infusedElement: row.infused_element as InfusableElement } : {}),
        ...(isRecord(row.item_stats) && Object.keys(row.item_stats).length > 0
          ? { bonusStats: row.item_stats as StatBonus }
          : {}),
      };
      if (row.storage_kind === "equipped" && typeof row.equip_slot === "string") {
        equipment[row.equip_slot as EquipSlot] = item;
      } else if (row.storage_kind === "stash") {
        stash.push(item);
      } else {
        bag.push(item);
      }
    }

    const defaultProgress = createEmptyProgress();
    const progress: AuthoritativeProgress = progRow
      ? {
          unlockedElements: Array.isArray(progRow.unlocked_elements)
            ? progRow.unlocked_elements as CanonicalElement[]
            : defaultProgress.unlockedElements,
          unlockedWaypoints: Array.isArray(progRow.unlocked_waypoints)
            ? progRow.unlocked_waypoints as string[]
            : defaultProgress.unlockedWaypoints,
          unlockedMapWaypoints: isRecord(progRow.unlocked_map_waypoints)
            ? progRow.unlocked_map_waypoints as Partial<Record<MapId, string[]>>
            : defaultProgress.unlockedMapWaypoints,
          discoveredMapIds: Array.isArray(progRow.discovered_map_ids)
            ? progRow.discovered_map_ids as MapId[]
            : defaultProgress.discoveredMapIds,
          openedChests: isRecord(progRow.opened_chests)
            ? progRow.opened_chests as Partial<Record<MapId, string[]>>
            : defaultProgress.openedChests,
          defeatedBossIds: Array.isArray(progRow.defeated_boss_ids)
            ? progRow.defeated_boss_ids as string[]
            : defaultProgress.defeatedBossIds,
          worldBossKills: isRecord(progRow.world_boss_kills) && isRecord(progRow.world_boss_kills.the_eraser)
            ? {
                the_eraser: {
                  kills: typeof progRow.world_boss_kills.the_eraser.kills === "number"
                    ? progRow.world_boss_kills.the_eraser.kills
                    : 0,
                  lastKilledAt: typeof progRow.world_boss_kills.the_eraser.lastKilledAt === "string"
                    ? progRow.world_boss_kills.the_eraser.lastKilledAt
                    : null,
                  lastShardId: typeof progRow.world_boss_kills.the_eraser.lastShardId === "string"
                    ? progRow.world_boss_kills.the_eraser.lastShardId
                    : null,
                },
              }
            : defaultProgress.worldBossKills,
          discoveredLore: Array.isArray(progRow.discovered_lore)
            ? progRow.discovered_lore as string[]
            : defaultProgress.discoveredLore,
          unlockedHiddenItems: Array.isArray(progRow.unlocked_hidden_items)
            ? progRow.unlocked_hidden_items as string[]
            : defaultProgress.unlockedHiddenItems,
          unlockedHiddenRecipes: Array.isArray(progRow.unlocked_hidden_recipes)
            ? progRow.unlocked_hidden_recipes as string[]
            : defaultProgress.unlockedHiddenRecipes,
          quests: isRecord(progRow.quests)
            ? progRow.quests as Record<string, QuestProgress>
            : defaultProgress.quests,
          stats: isRecord(progRow.stats)
            ? {
                kills: typeof progRow.stats.kills === "number" ? progRow.stats.kills : 0,
                mined: typeof progRow.stats.mined === "number" ? progRow.stats.mined : 0,
                chestsOpened: typeof progRow.stats.chestsOpened === "number" ? progRow.stats.chestsOpened : 0,
                bossesDefeated: typeof progRow.stats.bossesDefeated === "number" ? progRow.stats.bossesDefeated : 0,
                reactionsTriggered: typeof progRow.stats.reactionsTriggered === "number" ? progRow.stats.reactionsTriggered : 0,
              }
            : defaultProgress.stats,
          progression: isRecord(progRow.progression)
            ? {
                completedTrials: Array.isArray(progRow.progression.completedTrials)
                  ? progRow.progression.completedTrials as string[]
                  : [],
                chronicleEntries: Array.isArray(progRow.progression.chronicleEntries)
                  ? progRow.progression.chronicleEntries as string[]
                  : [],
                selectedTitle: typeof progRow.progression.selectedTitle === "string"
                  ? progRow.progression.selectedTitle
                  : "wanderer",
                selectedAura: typeof progRow.progression.selectedAura === "string"
                  ? progRow.progression.selectedAura
                  : "none",
              }
            : defaultProgress.progression,
        }
      : defaultProgress;

    return {
      isGuest: false,
      profile,
      equipment,
      bag,
      stash,
      bagCapacity: 40,
      backpackTier: 0,
      progress,
    };
  }

  async flushAuthoritativeCharacter(
    snapshot: AuthoritativeCharacterSnapshot,
    dirty: AuthoritativeDirtyFlags
  ): Promise<void> {
    if (snapshot.isGuest) return;
    const nowIso = new Date().toISOString();
    const userId = snapshot.profile.userId;

    if (dirty.profile) {
      const { error } = await this.client.from("player_profiles").upsert(
        {
          user_id: userId,
          username: snapshot.profile.username,
          active_class: snapshot.profile.activeClass,
          level: snapshot.profile.level,
          xp: snapshot.profile.xp,
          xp_next: snapshot.profile.xpNext,
          gold: snapshot.profile.gold,
          hp: snapshot.profile.hp,
          stat_points: snapshot.profile.statPoints,
          allocated_stats: snapshot.profile.allocatedStats,
          respawn_waypoint_id: snapshot.profile.respawnWaypointId,
          last_map_id: snapshot.profile.lastMapId,
          last_x: snapshot.profile.lastX,
          last_y: snapshot.profile.lastY,
          updated_at: nowIso,
        },
        { onConflict: "user_id" }
      );
      if (error) {
        throw new PlayerDataError("Không thể lưu hồ sơ nhân vật.", 503, { cause: error });
      }
    }

    if (dirty.inventory) {
      const rows: Array<Record<string, unknown>> = [];
      for (const [slot, item] of Object.entries(snapshot.equipment) as [EquipSlot, ItemInstance | undefined][]) {
        if (!item) continue;
        rows.push(inventoryRowFromItem(userId, item, "equipped", slot, nowIso));
      }
      for (const item of snapshot.bag) {
        rows.push(inventoryRowFromItem(userId, item, "bag", null, nowIso));
      }
      for (const item of snapshot.stash) {
        rows.push(inventoryRowFromItem(userId, item, "stash", null, nowIso));
      }

      const { error: delErr } = await this.client
        .from("player_inventories")
        .delete()
        .eq("user_id", userId);
      if (delErr) {
        throw new PlayerDataError("Không thể đồng bộ túi đồ nhân vật.", 503, { cause: delErr });
      }
      if (rows.length > 0) {
        const { error: insErr } = await this.client.from("player_inventories").insert(rows);
        if (insErr) {
          throw new PlayerDataError("Không thể lưu vật phẩm nhân vật.", 503, { cause: insErr });
        }
      }
    }

    if (dirty.progress) {
      const { error } = await this.client.from("player_progress").upsert(
        {
          user_id: userId,
          unlocked_elements: snapshot.progress.unlockedElements,
          unlocked_waypoints: snapshot.progress.unlockedWaypoints,
          unlocked_map_waypoints: snapshot.progress.unlockedMapWaypoints,
          discovered_map_ids: snapshot.progress.discoveredMapIds,
          opened_chests: snapshot.progress.openedChests,
          defeated_boss_ids: snapshot.progress.defeatedBossIds,
          world_boss_kills: snapshot.progress.worldBossKills,
          discovered_lore: snapshot.progress.discoveredLore,
          unlocked_hidden_items: snapshot.progress.unlockedHiddenItems,
          unlocked_hidden_recipes: snapshot.progress.unlockedHiddenRecipes,
          quests: snapshot.progress.quests,
          stats: snapshot.progress.stats,
          progression: snapshot.progress.progression,
          updated_at: nowIso,
        },
        { onConflict: "user_id" }
      );
      if (error) {
        throw new PlayerDataError("Không thể lưu tiến độ nhân vật.", 503, { cause: error });
      }
    }
  }
}

function inventoryRowFromItem(
  userId: string,
  item: ItemInstance,
  storageKind: "equipped" | "bag" | "stash",
  equipSlot: EquipSlot | null,
  updatedAt: string
): Record<string, unknown> {
  const def = ITEMS[item.defId];
  return {
    user_id: userId,
    item_uid: item.uid,
    def_id: item.defId,
    storage_kind: storageKind,
    equip_slot: equipSlot,
    class_lock: def?.requiredClass ?? "all",
    qty: item.qty,
    enhance_level: item.enhanceLevel,
    pity_bonus: item.pityBonus ?? 0,
    infused_element: item.infusedElement ?? null,
    item_stats: item.bonusStats ?? {},
    updated_at: updatedAt,
  };
}

function createEmptyProgress(): AuthoritativeProgress {
  return {
    unlockedElements: [],
    unlockedWaypoints: ["wp_town"],
    unlockedMapWaypoints: {},
    discoveredMapIds: ["town"],
    openedChests: {},
    defeatedBossIds: [],
    worldBossKills: {
      the_eraser: { kills: 0, lastKilledAt: null, lastShardId: null },
    },
    discoveredLore: [],
    unlockedHiddenItems: [],
    unlockedHiddenRecipes: [],
    quests: {},
    stats: {
      kills: 0,
      mined: 0,
      chestsOpened: 0,
      bossesDefeated: 0,
      reactionsTriggered: 0,
    },
    progression: {
      completedTrials: [],
      chronicleEntries: [],
      selectedTitle: "wanderer",
      selectedAura: "none",
    },
  };
}

function snapshotFromLegacySave(
  userId: string,
  username: string,
  save: SaveDataV2 | null
): AuthoritativeCharacterSnapshot {
  const nowIso = new Date().toISOString();
  if (!save) {
    return {
      isGuest: false,
      profile: {
        userId,
        username,
        activeClass: "prism_knight",
        level: 1,
        xp: 0,
        xpNext: 100,
        gold: 0,
        hp: 120,
        statPoints: 0,
        allocatedStats: { str: 0, vit: 0, agi: 0, crt: 0 },
        respawnWaypointId: "wp_town",
        lastMapId: "town",
        lastX: 0,
        lastY: 0,
        updatedAt: nowIso,
      },
      equipment: {},
      bag: [],
      stash: [],
      bagCapacity: 40,
      backpackTier: 0,
      progress: createEmptyProgress(),
    };
  }
  const allocated: AllocatedStats = save.player.allocatedStats ?? { str: 0, vit: 0, agi: 0, crt: 0 };
  const progress = createEmptyProgress();
  progress.unlockedWaypoints = save.unlockedWaypoints?.length ? save.unlockedWaypoints : ["wp_town"];
  progress.unlockedMapWaypoints = save.unlockedMapWaypointsByMap ?? {};
  progress.discoveredMapIds = save.discoveredMapIds?.length ? save.discoveredMapIds : ["town"];
  progress.openedChests = save.openedChestsByMap ?? {};
  progress.defeatedBossIds = save.defeatedBossIds ?? [];
  if (progress.defeatedBossIds.includes("boss_the_eraser")) {
    progress.worldBossKills.the_eraser.kills = Math.max(1, save.stats?.bossesDefeated ?? 1);
  }
  progress.discoveredLore = save.discoveredLore ?? [];
  progress.unlockedHiddenItems = save.unlockedHiddenItems ?? [];
  progress.unlockedHiddenRecipes = save.unlockedHiddenRecipes ?? [];
  progress.quests = save.quests ?? {};
  progress.stats = {
    kills: save.stats?.kills ?? 0,
    mined: save.stats?.mined ?? 0,
    chestsOpened: save.stats?.chestsOpened ?? 0,
    bossesDefeated: save.stats?.bossesDefeated ?? 0,
    reactionsTriggered: save.stats?.reactionsTriggered ?? 0,
  };
  if (save.progression) {
    progress.progression = { ...save.progression };
  }

  return {
    isGuest: false,
    profile: {
      userId,
      username,
      activeClass: save.classId,
      level: save.player.level,
      xp: save.player.xp,
      xpNext: save.player.xpNext,
      gold: save.player.gold,
      hp: save.player.hp,
      statPoints: save.player.statPoints ?? 0,
      allocatedStats: allocated,
      respawnWaypointId: save.player.respawnWaypointId || "wp_town",
      lastMapId: (save.mapId ?? "town") as MapId,
      lastX: save.player.x,
      lastY: save.player.y,
      updatedAt: nowIso,
    },
    equipment: save.equipment ?? {},
    bag: save.bag ?? [],
    stash: save.stash ?? [],
    bagCapacity: save.bagCapacity ?? 40,
    backpackTier: save.backpackTier ?? 0,
    progress,
  };
}
