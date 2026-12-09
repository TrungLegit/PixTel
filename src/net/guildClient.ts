import { getApiBase } from "../config/api";
import type {
  GuildEmblem,
  GuildJoinMode,
  GuildLevelEntry,
  GuildPassiveBuffs,
  GuildRole,
} from "../data/guildConfig";
import type { ItemInstance, SaveDataV2 } from "../data/types";
import type { AccessTokenProvider } from "./cloudSaveClient";

export class GuildApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string
  ) {
    super(message);
    this.name = "GuildApiError";
  }
}

export interface GuildSummaryDto {
  id: string;
  name: string;
  tag: string;
  emblem: GuildEmblem;
  leaderId: string;
  leaderUsername: string | null;
  level: number;
  xp: number;
  goldTreasury: number;
  vaultCapacity: number;
  joinMode: GuildJoinMode;
  minLevel: number;
  motd: string;
  weeklyContribution: number;
  memberCount: number;
  maxMembers: number;
  buffs: GuildPassiveBuffs;
  createdAt: string;
  updatedAt: string;
}

export interface GuildMemberDto {
  guildId: string;
  userId: string;
  username: string;
  role: GuildRole;
  contributionXp: number;
  contributionGold: number;
  dailyWithdrawCount: number;
  dailyWithdrawGold: number;
  withdrawResetDate: string;
  joinedAt: string;
}

export interface GuildApplicationDto {
  id: string;
  guildId: string;
  guildName?: string;
  guildTag?: string;
  userId: string;
  username: string;
  kind: "invite" | "application";
  invitedBy: string | null;
  invitedByUsername?: string | null;
  message: string;
  status: "pending" | "accepted" | "declined" | "cancelled" | "expired";
  expiresAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface GuildDetailsDto {
  guild: GuildSummaryDto;
  members: GuildMemberDto[];
  buffs: GuildPassiveBuffs;
  levelInfo: GuildLevelEntry;
  myRole: GuildRole | null;
  pendingApplications?: GuildApplicationDto[];
}

export interface GuildLogDto {
  id: string;
  guildId: string;
  actorId: string | null;
  actorUsername: string | null;
  targetUserId: string | null;
  targetUsername: string | null;
  action: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface GuildSaveSyncPayload {
  save: SaveDataV2;
  version: number;
  updatedAt: string;
}

export type AuthoritativeSaveSyncHandler = (payload: GuildSaveSyncPayload) => void;

export interface CreateGuildRequest {
  name: string;
  tag: string;
  emblem?: Partial<GuildEmblem>;
  joinMode?: GuildJoinMode;
  minLevel?: number;
  motd?: string;
  characterSlot?: number;
}

export interface CreateGuildResponse {
  guild: GuildSummaryDto;
  member: GuildMemberDto;
  buffs: GuildPassiveBuffs;
  save?: SaveDataV2;
  version?: number;
  updatedAt?: string;
}

export interface SearchGuildsParams {
  query?: string;
  joinMode?: GuildJoinMode;
  minLevelMax?: number;
  includeFull?: boolean;
  limit?: number;
  offset?: number;
}

export interface MyGuildResponse {
  guild: GuildSummaryDto | null;
  member: GuildMemberDto | null;
  buffs: GuildPassiveBuffs | null;
  pendingInvites: GuildApplicationDto[];
}

export interface GuildVaultItemDto {
  id: string;
  guildId: string;
  item: ItemInstance;
  depositedBy: string | null;
  depositedByUsername?: string | null;
  depositedAt: string;
}

export interface GuildVaultLogDto {
  id: string;
  guildId: string;
  actorId: string | null;
  actorUsername?: string | null;
  action: "deposit_item" | "withdraw_item" | "deposit_gold" | "withdraw_gold" | string;
  itemDefId?: string | null;
  itemQty?: number | null;
  goldAmount?: number | null;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface GuildVaultQuotaDto {
  itemsUsed: number;
  itemsLimit: number;
  goldUsed: number;
  goldLimit: number;
  resetDate: string;
}

export interface GuildVaultSnapshot {
  guildId: string;
  capacity: number;
  goldTreasury: number;
  items: GuildVaultItemDto[];
  logs?: GuildVaultLogDto[];
  myDailyQuota?: GuildVaultQuotaDto;
}

export type GuildVaultActionPayload =
  | { action: "deposit_item"; uid: string; qty?: number }
  | { action: "withdraw_item"; vaultItemId: string; qty?: number }
  | { action: "deposit_gold"; amount: number }
  | { action: "withdraw_gold"; amount: number };

export interface GuildVaultMutationResponse {
  vault: GuildVaultSnapshot;
  save?: SaveDataV2;
  version?: number;
  updatedAt?: string;
}

export interface GuildMissionDto {
  id: string;
  guildId: string;
  periodType: "daily" | "weekly";
  periodKey: string;
  missionDefId: string;
  title: string;
  description: string;
  kind: string;
  progress: number;
  target: number;
  xpReward: number;
  goldReward: number;
  completedAt: string | null;
  claimedAt: string | null;
}

export interface GuildMissionsResponse {
  guildId: string;
  periodKeys: { daily: string; weekly: string };
  missions: GuildMissionDto[];
}

export interface ClaimGuildMissionResponse {
  guild: GuildSummaryDto;
  mission: GuildMissionDto;
  leveledUp: boolean;
}

export interface GuildRankingEntryDto {
  rank: number;
  guildId: string;
  name: string;
  tag: string;
  emblem: GuildEmblem;
  level: number;
  xp: number;
  weeklyContribution: number;
  memberCount: number;
  maxMembers: number;
}

export interface UpdateGuildSettingsRequest {
  motd?: string;
  emblem?: Partial<GuildEmblem>;
  joinMode?: GuildJoinMode;
  minLevel?: number;
}

export function newGuildIdempotencyKey(): string {
  return crypto.randomUUID();
}

export class GuildClient {
  private account: AccessTokenProvider | null;
  private readonly fetchImpl: typeof fetch;
  private readonly explicitApiBase: string | null;
  private onSaveSync?: AuthoritativeSaveSyncHandler;

  constructor(
    account: AccessTokenProvider | null = null,
    fetchImpl: typeof fetch = (...args) => globalThis.fetch(...args),
    apiBase?: string,
    onSaveSync?: AuthoritativeSaveSyncHandler
  ) {
    this.account = account;
    this.fetchImpl = fetchImpl;
    this.explicitApiBase = apiBase !== undefined ? apiBase.replace(/\/+$/, "") : null;
    this.onSaveSync = onSaveSync;
  }

  private resolveApiBase(): string {
    return this.explicitApiBase !== null ? this.explicitApiBase : getApiBase().replace(/\/+$/, "");
  }

  get hasAccount(): boolean {
    return this.account !== null;
  }

  setAccountProvider(account: AccessTokenProvider | null): void {
    this.account = account;
  }

  setOnSaveSync(handler: AuthoritativeSaveSyncHandler | undefined): void {
    this.onSaveSync = handler;
  }

  async searchGuilds(params: SearchGuildsParams = {}): Promise<GuildSummaryDto[]> {
    const query = new URLSearchParams();
    if (params.query) query.set("q", params.query);
    if (params.joinMode) query.set("joinMode", params.joinMode);
    if (params.minLevelMax !== undefined) query.set("minLevelMax", String(params.minLevelMax));
    if (params.includeFull !== undefined) query.set("includeFull", String(params.includeFull));
    if (params.limit !== undefined) query.set("limit", String(params.limit));
    if (params.offset !== undefined) query.set("offset", String(params.offset));
    const qs = query.toString();
    const res = await this.request<{ guilds: GuildSummaryDto[] } | GuildSummaryDto[]>(
      `/api/guilds${qs ? `?${qs}` : ""}`,
      { requireAuth: false }
    );
    return Array.isArray(res) ? res : res.guilds;
  }

  async getRankings(limit = 25): Promise<GuildRankingEntryDto[]> {
    const res = await this.request<{ rankings: GuildRankingEntryDto[] } | GuildRankingEntryDto[]>(
      `/api/guilds/rankings?limit=${encodeURIComponent(String(limit))}`,
      { requireAuth: false }
    );
    return Array.isArray(res) ? res : res.rankings;
  }

  getMyGuild(): Promise<MyGuildResponse> {
    return this.request<MyGuildResponse>("/api/guilds/me", { requireAuth: true });
  }

  getGuildDetails(guildId: string): Promise<GuildDetailsDto> {
    return this.request<GuildDetailsDto>(`/api/guilds/${encodeURIComponent(guildId)}`, {
      requireAuth: false,
    });
  }

  async createGuild(
    input: CreateGuildRequest,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<CreateGuildResponse> {
    const res = await this.request<CreateGuildResponse>("/api/guilds", {
      method: "POST",
      requireAuth: true,
      idempotencyKey,
      body: JSON.stringify(input),
    });
    this.notifySaveSync(res);
    return res;
  }

  updateSettings(
    guildId: string,
    patch: UpdateGuildSettingsRequest,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<GuildSummaryDto> {
    return this.request<GuildSummaryDto>(`/api/guilds/${encodeURIComponent(guildId)}`, {
      method: "PATCH",
      requireAuth: true,
      idempotencyKey,
      body: JSON.stringify(patch),
    });
  }

  disbandGuild(
    guildId: string,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<{ disbanded: true; guildId: string; guildName: string; guildTag: string }> {
    return this.request(`/api/guilds/${encodeURIComponent(guildId)}`, {
      method: "DELETE",
      requireAuth: true,
      idempotencyKey,
    });
  }

  applyToGuild(
    guildId: string,
    message = "",
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<{
    joined: boolean;
    status: "accepted" | "pending";
    guild: GuildSummaryDto;
    member: GuildMemberDto | null;
    application: GuildApplicationDto | null;
  }> {
    return this.request(`/api/guilds/${encodeURIComponent(guildId)}/apply`, {
      method: "POST",
      requireAuth: true,
      idempotencyKey,
      body: JSON.stringify({ message }),
    });
  }

  invitePlayer(
    guildId: string,
    target: { userId?: string; username?: string; message?: string },
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<GuildApplicationDto> {
    return this.request(`/api/guilds/${encodeURIComponent(guildId)}/invite`, {
      method: "POST",
      requireAuth: true,
      idempotencyKey,
      body: JSON.stringify(target),
    });
  }

  respondToInvite(
    guildId: string,
    applicationId: string,
    accept: boolean,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<{
    accepted: boolean;
    application: GuildApplicationDto;
    guild: GuildSummaryDto | null;
    member: GuildMemberDto | null;
  }> {
    return this.request(`/api/guilds/${encodeURIComponent(guildId)}/respond`, {
      method: "POST",
      requireAuth: true,
      idempotencyKey,
      body: JSON.stringify({ kind: "invite", applicationId, accept }),
    });
  }

  reviewApplication(
    guildId: string,
    applicationId: string,
    approve: boolean,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<{
    approved: boolean;
    application: GuildApplicationDto;
    guild: GuildSummaryDto | null;
    member: GuildMemberDto | null;
  }> {
    return this.request(`/api/guilds/${encodeURIComponent(guildId)}/respond`, {
      method: "POST",
      requireAuth: true,
      idempotencyKey,
      body: JSON.stringify({ kind: "application", applicationId, approve }),
    });
  }

  kickMember(
    guildId: string,
    targetUserId: string,
    reason = "",
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<{ guild: GuildSummaryDto; kickedMember: GuildMemberDto }> {
    return this.request(`/api/guilds/${encodeURIComponent(guildId)}/kick`, {
      method: "POST",
      requireAuth: true,
      idempotencyKey,
      body: JSON.stringify({ targetUserId, reason }),
    });
  }

  promoteOrDemoteMember(
    guildId: string,
    targetUserId: string,
    nextRole: GuildRole,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<{ guild: GuildSummaryDto; member: GuildMemberDto; previousRole: GuildRole }> {
    return this.request(`/api/guilds/${encodeURIComponent(guildId)}/promote`, {
      method: "POST",
      requireAuth: true,
      idempotencyKey,
      body: JSON.stringify({ targetUserId, nextRole }),
    });
  }

  transferLeadership(
    guildId: string,
    targetUserId: string,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<{
    guildId: string;
    previousLeaderId: string;
    newLeaderId: string;
    updatedAt: string;
  }> {
    return this.request(`/api/guilds/${encodeURIComponent(guildId)}/transfer`, {
      method: "POST",
      requireAuth: true,
      idempotencyKey,
      body: JSON.stringify({ targetUserId }),
    });
  }

  leaveGuild(
    guildId: string,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<{ left: true; disbanded: boolean; guildId: string }> {
    return this.request(`/api/guilds/${encodeURIComponent(guildId)}/leave`, {
      method: "POST",
      requireAuth: true,
      idempotencyKey,
      body: JSON.stringify({}),
    });
  }

  getVault(guildId: string): Promise<GuildVaultSnapshot> {
    return this.request<GuildVaultSnapshot>(
      `/api/guilds/${encodeURIComponent(guildId)}/vault`,
      { requireAuth: true }
    );
  }

  async vaultAction(
    guildId: string,
    payload: GuildVaultActionPayload,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<GuildVaultMutationResponse> {
    const res = await this.request<GuildVaultMutationResponse>(
      `/api/guilds/${encodeURIComponent(guildId)}/vault`,
      {
        method: "POST",
        requireAuth: true,
        idempotencyKey,
        body: JSON.stringify(payload),
      }
    );
    this.notifySaveSync(res);
    return res;
  }

  depositVaultItem(
    guildId: string,
    uid: string,
    qty?: number,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<GuildVaultMutationResponse> {
    return this.vaultAction(guildId, { action: "deposit_item", uid, qty }, idempotencyKey);
  }

  withdrawVaultItem(
    guildId: string,
    vaultItemId: string,
    qty?: number,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<GuildVaultMutationResponse> {
    return this.vaultAction(
      guildId,
      { action: "withdraw_item", vaultItemId, qty },
      idempotencyKey
    );
  }

  depositVaultGold(
    guildId: string,
    amount: number,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<GuildVaultMutationResponse> {
    return this.vaultAction(guildId, { action: "deposit_gold", amount }, idempotencyKey);
  }

  withdrawVaultGold(
    guildId: string,
    amount: number,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<GuildVaultMutationResponse> {
    return this.vaultAction(guildId, { action: "withdraw_gold", amount }, idempotencyKey);
  }

  getMissions(guildId: string): Promise<GuildMissionsResponse> {
    return this.request<GuildMissionsResponse>(
      `/api/guilds/${encodeURIComponent(guildId)}/missions`,
      { requireAuth: true }
    );
  }

  claimMission(
    guildId: string,
    missionId: string,
    idempotencyKey = newGuildIdempotencyKey()
  ): Promise<ClaimGuildMissionResponse> {
    return this.request<ClaimGuildMissionResponse>(
      `/api/guilds/${encodeURIComponent(guildId)}/missions`,
      {
        method: "POST",
        requireAuth: true,
        idempotencyKey,
        body: JSON.stringify({ missionId }),
      }
    );
  }

  async getLogs(
    guildId: string,
    params: { limit?: number; offset?: number; action?: string } = {}
  ): Promise<GuildLogDto[]> {
    const query = new URLSearchParams();
    if (params.limit !== undefined) query.set("limit", String(params.limit));
    if (params.offset !== undefined) query.set("offset", String(params.offset));
    if (params.action) query.set("action", params.action);
    const qs = query.toString();
    const res = await this.request<{ logs: GuildLogDto[] } | GuildLogDto[]>(
      `/api/guilds/${encodeURIComponent(guildId)}/logs${qs ? `?${qs}` : ""}`,
      { requireAuth: true }
    );
    return Array.isArray(res) ? res : res.logs;
  }

  private notifySaveSync(payload: {
    save?: SaveDataV2;
    version?: number;
    updatedAt?: string;
  }): void {
    if (
      this.onSaveSync &&
      payload.save &&
      typeof payload.version === "number" &&
      typeof payload.updatedAt === "string"
    ) {
      this.onSaveSync({
        save: payload.save,
        version: payload.version,
        updatedAt: payload.updatedAt,
      });
    }
  }

  private async request<T>(
    path: string,
    options: {
      method?: string;
      body?: string;
      idempotencyKey?: string;
      requireAuth: boolean;
    }
  ): Promise<T> {
    const token = this.account ? await this.account.accessToken() : null;
    if (options.requireAuth && !token) {
      throw new GuildApiError(401, "Vui lòng đăng nhập để sử dụng tính năng bang hội.", "unauthorized");
    }

    const baseHref = typeof window !== "undefined" ? window.location.href : "http://127.0.0.1";
    const url = new URL(`${this.resolveApiBase()}${path}`, baseHref);
    const headers = new Headers();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (options.body) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

    const response = await this.fetchImpl(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });

    const payload = (await response.json().catch(() => null)) as
      | (T & { error?: string; code?: string })
      | null;

    if (!response.ok || payload === null) {
      throw new GuildApiError(
        response.status,
        payload && typeof payload.error === "string"
          ? payload.error
          : `Dịch vụ bang hội trả về lỗi ${response.status}.`,
        payload && typeof payload.code === "string" ? payload.code : undefined
      );
    }
    return payload;
  }
}
