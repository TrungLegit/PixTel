import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const UTC7_OFFSET_MS = 7 * 60 * 60 * 1000;
const CYCLE_ID_RE = /^[a-z0-9_]{3,32}$/;
const ATT_COST_GOLD = 50;
const ATT_MAX_CATCHUP = 6;
const ATT_TOTAL_DAYS = 7;
const ATT_MAIL_EXPIRY_DAYS = 30;
const LEADERBOARD_CACHE_TTL_MS = 15_000;
const GIFTCODES_PUBLIC_CACHE_TTL_MS = 15_000;
const LIVE_EVENTS_CACHE_TTL_MS = 15_000;

const leaderboardCache = new Map<
  number,
  { expiresAt: number; payload: { players: unknown[]; guilds: unknown[]; updatedAt: string } }
>();
let publicGiftCodesCache: { expiresAt: number; codes: unknown[] } | null = null;
let liveEventsCache: { expiresAt: number; rows: Array<Record<string, unknown>> } | null = null;

export const STACKABLE_DEF_IDS: string[] = [
  "pot_hp_small", "pot_hp", "pot_hp_greater", "pot_hp_supreme", "pot_elixir_chroma",
  "pot_stamina_minor", "pot_stamina", "pot_wind_surge", "pot_might_brew", "pot_tonic",
  "pot_overdrive_vial", "pot_coating", "charm_undying", "pot_aegis_flask",
  "mat_iron_ore", "mat_glitch_core", "mat_prism_shard", "mat_quartz_shard", "mat_amber_gem",
  "mat_void_prism", "mat_pigment_red", "mat_pigment_cyan", "mat_pigment_green",
  "mat_pigment_gold", "mat_pigment_void", "mat_pigment_chroma", "mat_pigment_wind",
  "mat_pigment_quake", "mat_warden_crest", "mat_crystal_heart", "mat_amber_fang",
  "mat_origin_star", "key_season_spring", "key_season_winter", "key_season_summer",
  "key_season_eclipse", "mat_ancient_sap", "mat_elder_core", "mat_blood_shard",
  "mat_eclipse_coal", "mat_meteor_shard", "mat_eclipse_heart", "mat_coral_pearl",
  "mat_tide_salt", "mat_marsh_peat", "mat_marsh_lotus", "mat_magma_core",
  "mat_obsidian_shard", "mat_frost_crystal", "mat_permafrost_core", "cs_mirage_vial",
  "cs_fate_die", "ev_festival_elixir", "rename_ticket",
];
const STACKABLE_SET = new Set(STACKABLE_DEF_IDS);

type AttItem = { defId: string; qty: number; enhanceLevel?: number };

const ATT_REWARDS: Array<{
  dayIndex: number;
  title: string;
  subtitle: string;
  isMilestone: boolean;
  highlightRarity: string;
  gold: number;
  baseItems: AttItem[];
  classItems?: Record<string, AttItem[]>;
}> = [
  {
    dayIndex: 1,
    title: "Khởi Hành Tân Thủ",
    subtitle: "Hành trang hồi phục ngày đầu tại Thị Trấn Khởi Nguyên",
    isMilestone: false,
    highlightRarity: "common",
    gold: 100,
    baseItems: [{ defId: "pot_hp_small", qty: 5 }, { defId: "pot_stamina_minor", qty: 3 }],
  },
  {
    dayIndex: 2,
    title: "Hành Trang Lăng Kính",
    subtitle: "Nguyên liệu tôi luyện & bình thuốc tăng tốc khám phá",
    isMilestone: false,
    highlightRarity: "uncommon",
    gold: 150,
    baseItems: [{ defId: "mat_prism_shard", qty: 8 }, { defId: "pot_hp", qty: 3 }, { defId: "pot_stamina", qty: 2 }],
  },
  {
    dayIndex: 3,
    title: "Vũ Khí Đồng Hành",
    subtitle: "Mốc 3 ngày: Vũ khí Thảo Nguyên +1 đúng hệ Class!",
    isMilestone: true,
    highlightRarity: "uncommon",
    gold: 250,
    baseItems: [{ defId: "mat_prism_shard", qty: 12 }, { defId: "pot_hp", qty: 4 }],
    classItems: {
      prism_knight: [{ defId: "wpn_meadow_edge", qty: 1, enhanceLevel: 1 }],
      chroma_mage: [{ defId: "wpn_meadow_wand", qty: 1, enhanceLevel: 1 }],
      bit_rogue: [{ defId: "wpn_leaf_daggers", qty: 1, enhanceLevel: 1 }],
      pixel_tinker: [{ defId: "wpn_volt_blaster", qty: 1, enhanceLevel: 1 }],
      chroma_ranger: [{ defId: "wpn_emerald_recurve", qty: 1, enhanceLevel: 1 }],
    },
  },
  {
    dayIndex: 4,
    title: "Tôi Luyện Sắc Tố",
    subtitle: "Tích trữ Mảnh Lăng Kính & Tinh Thể Thạch Anh",
    isMilestone: false,
    highlightRarity: "rare",
    gold: 350,
    baseItems: [{ defId: "mat_prism_shard", qty: 18 }, { defId: "mat_quartz_shard", qty: 4 }, { defId: "pot_stamina", qty: 4 }],
  },
  {
    dayIndex: 5,
    title: "Giáp Hộ Thân Thảo Nguyên",
    subtitle: "Áo Giáp Lá Ngọc +2 & Dược phẩm tăng sức bền",
    isMilestone: false,
    highlightRarity: "uncommon",
    gold: 450,
    baseItems: [{ defId: "arm_meadow_mail", qty: 1, enhanceLevel: 2 }, { defId: "pot_hp_greater", qty: 3 }, { defId: "pot_stamina", qty: 3 }],
  },
  {
    dayIndex: 6,
    title: "Chìa Khóa Đột Phá",
    subtitle: "Chìa Rương Mùa Xuân mở kho báu + Dược Phẩm Quang Phổ",
    isMilestone: false,
    highlightRarity: "rare",
    gold: 600,
    baseItems: [{ defId: "key_season_spring", qty: 1 }, { defId: "mat_prism_shard", qty: 25 }, { defId: "pot_tonic", qty: 3 }],
  },
  {
    dayIndex: 7,
    title: "Chiến Binh Thất Sắc",
    subtitle: "Đại Mốc Ngày 7: Vũ Khí Sử Thi theo Class + Giáp Thạch Anh +2!",
    isMilestone: true,
    highlightRarity: "epic",
    gold: 1000,
    baseItems: [
      { defId: "arm_quartz_plate", qty: 1, enhanceLevel: 2 },
      { defId: "mat_prism_shard", qty: 35 },
      { defId: "pot_hp_greater", qty: 5 },
      { defId: "pot_stamina", qty: 5 },
    ],
    classItems: {
      prism_knight: [{ defId: "wpn_amber_fury", qty: 1, enhanceLevel: 0 }],
      chroma_mage: [{ defId: "wpn_amber_staff", qty: 1, enhanceLevel: 0 }],
      bit_rogue: [{ defId: "wpn_magma_fangs", qty: 1, enhanceLevel: 0 }],
      pixel_tinker: [{ defId: "wpn_thermal_repeater", qty: 1, enhanceLevel: 0 }],
      chroma_ranger: [{ defId: "wpn_blaze_elem_bow", qty: 1, enhanceLevel: 0 }],
    },
  },
];

const RESERVED_NAMES = new Set([
  "admin", "administrator", "mod", "moderator", "gm", "gamemaster", "system",
  "support", "staff", "dev", "pixtel", "aethel", "official", "root", "superuser",
  "elian", "lyra", "kyle", "mira", "theeraser", "eraser",
]);

const DEFAULT_EMBLEM = { icon: "prism", primaryColor: "#38bdf8", secondaryColor: "#fbbf24" };

function isRec(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function jResp(status: number, body: unknown, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function foldCharKey(raw: string): string {
  return raw
    .normalize("NFC")
    .trim()
    .replace(/ +/g, " ")
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "");
}

function getUtc7DateKey(ms: number): string {
  const d = new Date(ms + UTC7_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getUtc7NextMidnightMs(ms: number): number {
  const key = getUtc7DateKey(ms);
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d) + MS_PER_DAY - UTC7_OFFSET_MS;
}

function resolveAttReward(dayIndex: number, classId: string) {
  const def = ATT_REWARDS.find((d) => d.dayIndex === dayIndex) ?? ATT_REWARDS[0];
  const cid = VALID_ATTENDANCE_CLASSES.has(classId) ? classId : "prism_knight";
  const items = [...(def.classItems?.[cid] ?? []), ...def.baseItems];
  return { ...def, items };
}
const VALID_ATTENDANCE_CLASSES = new Set([
  "prism_knight", "chroma_mage", "bit_rogue", "pixel_tinker", "chroma_ranger",
]);

function mapPlayerMailToClientView(r: Record<string, unknown>, nowMs: number) {
  const att = isRec(r.attachments) ? r.attachments : {};
  const goldTotal = Math.max(0, Math.floor(Number(att.gold ?? 0) || 0));
  const items = Array.isArray(att.items)
    ? att.items.filter(isRec).map((it) => ({
        defId: String(it.defId ?? ""),
        qty: Math.max(1, Math.floor(Number(it.qty ?? 1) || 1)),
        ...(typeof it.enhanceLevel === "number" ? { enhanceLevel: it.enhanceLevel } : {}),
        ...(typeof it.infusedElement === "string" ? { infusedElement: it.infusedElement } : {}),
        ...(isRec(it.bonusStats) ? { bonusStats: it.bonusStats } : {}),
      }))
    : [];
  const claimedIndices = Array.isArray(r.claimedAttachmentIndices)
    ? r.claimedAttachmentIndices.map(Number)
    : Array.isArray(r.claimed_attachment_indices)
      ? r.claimed_attachment_indices.map(Number)
      : [];
  const claimedSet = new Set(claimedIndices);
  const goldClaimed = Boolean(r.goldClaimed ?? r.gold_claimed);
  const readAt = (r.readAt ?? r.read_at ?? null) as string | null;
  const claimedAt = (r.claimedAt ?? r.claimed_at ?? null) as string | null;
  const expiresAt = (r.expiresAt ?? r.expires_at ?? null) as string | null;
  const expiresMs = expiresAt ? Date.parse(expiresAt) : NaN;
  const isExpired = Number.isFinite(expiresMs) && expiresMs <= nowMs;
  const remainingGold = !goldClaimed && goldTotal > 0 ? goldTotal : 0;
  const remainingItems = items.filter((_, idx) => !claimedSet.has(idx));
  const goldDone = goldClaimed || goldTotal === 0;
  const fullyClaimed = claimedAt !== null || (goldDone && remainingItems.length === 0);
  const partialClaim = !fullyClaimed && (goldClaimed || claimedSet.size > 0);
  const hasUnclaimedRewards = remainingGold > 0 || remainingItems.length > 0;
  return {
    id: String(r.id),
    userId: String(r.userId ?? r.user_id ?? ""),
    sourceKind: String(r.sourceKind ?? r.source_kind ?? "system"),
    sourceRef: (r.sourceRef ?? r.source_ref ?? null) as string | null,
    title: String(r.title ?? ""),
    body: String(r.body ?? ""),
    attachments: { gold: goldTotal, items },
    claimedAttachmentIndices: claimedIndices,
    goldClaimed,
    readAt,
    claimedAt,
    expiresAt,
    createdAt: String(r.createdAt ?? r.created_at ?? new Date(nowMs).toISOString()),
    isRead: readAt !== null,
    isExpired,
    remainingGold,
    remainingItems,
    partialClaim,
    fullyClaimed,
    hasUnclaimedRewards,
  };
}

function mapPlayerMailToLegacyMessage(r: Record<string, unknown>, nowMs: number) {
  const view = mapPlayerMailToClientView(r, nowMs);
  const claimedSet = new Set(view.claimedAttachmentIndices);
  const attachments: Array<Record<string, unknown>> = [];
  if (view.attachments.gold > 0) {
    attachments.push({
      attachmentId: `${view.id}:gold`,
      kind: "currency",
      currency: "gold",
      amount: view.attachments.gold,
      claimed: view.goldClaimed,
    });
  }
  view.attachments.items.forEach((it, idx) => {
    attachments.push({
      attachmentId: `${view.id}:item:${idx}`,
      kind: "item",
      defId: it.defId,
      qty: it.qty,
      ...(it.enhanceLevel !== undefined ? { enhanceLevel: it.enhanceLevel } : {}),
      ...(it.infusedElement ? { infusedElement: it.infusedElement } : {}),
      claimed: claimedSet.has(idx),
    });
  });
  const sourceKind = view.sourceKind;
  const mailType =
    sourceKind === "gift_code" ? "gift_code" :
    sourceKind === "attendance" ? "checkin" :
    sourceKind === "event" || sourceKind === "event_shop" ? "event" :
    "reward";
  return {
    id: view.id,
    recipientUserId: view.userId,
    senderUserId: null,
    senderName: "Hệ Thống PIXTEL",
    mailType,
    subject: view.title,
    body: view.body,
    attachments,
    sourceType: sourceKind,
    sourceRef: view.sourceRef,
    isRead: view.isRead,
    readAt: view.readAt,
    claimedAt: view.claimedAt,
    expiresAt: view.expiresAt ?? new Date(nowMs + 30 * MS_PER_DAY).toISOString(),
    createdAt: view.createdAt,
    _storageTable: "player_mailbox",
  };
}

function mapLegacyMailRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    recipientUserId: String(r.recipient_user_id),
    senderUserId: (r.sender_user_id ?? null) as string | null,
    senderName: String(r.sender_name ?? "Hệ Thống PIXTEL"),
    mailType: String(r.mail_type ?? "system"),
    subject: String(r.subject ?? ""),
    body: String(r.body ?? ""),
    attachments: Array.isArray(r.attachments) ? r.attachments : [],
    sourceType: String(r.source_type ?? "system"),
    sourceRef: (r.source_ref ?? null) as string | null,
    isRead: Boolean(r.is_read),
    readAt: (r.read_at ?? null) as string | null,
    claimedAt: (r.claimed_at ?? null) as string | null,
    expiresAt: String(r.expires_at ?? new Date(Date.now() + 14 * MS_PER_DAY).toISOString()),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function guildBuffsForLevel(level: number) {
  return {
    xpBonusPct: Math.min(20, level),
    goldBonusPct: Math.min(15, Math.floor((level + 1) / 2)),
    dropLuckPct: Math.min(10, Math.floor(level / 2)),
  };
}

function computeGuildSummary(
  g: Record<string, unknown>,
  memberCount: number,
  leaderUsername: string | null
) {
  const level = Math.max(1, Number(g.level ?? 1));
  return {
    id: String(g.id),
    name: String(g.name),
    tag: String(g.tag),
    emblem: isRec(g.emblem) ? g.emblem : DEFAULT_EMBLEM,
    leaderId: String(g.leader_id),
    leaderUsername,
    level,
    xp: Number(g.xp ?? 0),
    goldTreasury: Number(g.gold_treasury ?? 0),
    vaultCapacity: Number(g.vault_capacity ?? 40),
    joinMode: String(g.join_mode ?? "approval"),
    minLevel: Number(g.min_level ?? 1),
    motd: String(g.motd ?? ""),
    weeklyContribution: Number(g.weekly_contribution ?? 0),
    memberCount,
    maxMembers: 20 + (level - 1) * 2,
    buffs: guildBuffsForLevel(level),
    createdAt: String(g.created_at ?? new Date().toISOString()),
    updatedAt: String(g.updated_at ?? new Date().toISOString()),
  };
}

function buildActiveEventView(
  evRow: Record<string, unknown>,
  progressRow: Record<string, unknown> | null,
  nowMs: number
) {
  const def = isRec(evRow.definition_json) ? evRow.definition_json : {};
  const stockCounts = isRec(evRow.shop_stock_counts) ? evRow.shop_stock_counts : {};
  const actionCounts = progressRow && isRec(progressRow.action_counts) ? progressRow.action_counts : {};
  const claimedTasks = new Set<string>(
    progressRow && Array.isArray(progressRow.claimed_task_ids)
      ? progressRow.claimed_task_ids.map(String)
      : []
  );
  const claimedMs = new Set<string>(
    progressRow && Array.isArray(progressRow.claimed_milestone_ids)
      ? progressRow.claimed_milestone_ids.map(String)
      : []
  );
  const userShop = progressRow && isRec(progressRow.shop_purchase_counts)
    ? progressRow.shop_purchase_counts
    : {};
  const points = progressRow ? Math.max(0, Number(progressRow.points ?? 0)) : 0;
  const currencyBalance = progressRow ? Math.max(0, Number(progressRow.currency_balance ?? 0)) : 0;

  const tasks = Array.isArray(def.tasks)
    ? def.tasks.filter(isRec).map((t) => {
        const id = String(t.id ?? "");
        const actionKind = String(t.actionKind ?? "kill_enemies");
        const targetCount = Math.max(1, Number(t.targetCount ?? 1));
        const currentCount = Math.max(0, Number(actionCounts[actionKind] ?? 0));
        const claimed = claimedTasks.has(id);
        return {
          ...t,
          id,
          actionKind,
          targetCount,
          currentCount,
          claimed,
          canClaim: Boolean(progressRow) && !claimed && currentCount >= targetCount,
        };
      })
    : [];

  const milestones = Array.isArray(def.milestones)
    ? def.milestones.filter(isRec).map((m) => {
        const id = String(m.id ?? "");
        const reqPts = Math.max(0, Number(m.pointsRequired ?? 0));
        const claimed = claimedMs.has(id);
        return {
          ...m,
          id,
          pointsRequired: reqPts,
          claimed,
          canClaim: Boolean(progressRow) && !claimed && points >= reqPts,
        };
      })
    : [];

  const shopItems = Array.isArray(def.shopItems)
    ? def.shopItems.filter(isRec).map((s) => {
        const offerId = String(s.offerId ?? "");
        const userLimit = Math.max(1, Number(s.purchaseLimitPerUser ?? 1));
        const globalLimit = typeof s.globalStockLimit === "number" ? s.globalStockLimit : undefined;
        const purchasedByUser = Math.max(0, Number(userShop[offerId] ?? 0));
        const globalPurchased = Math.max(0, Number(stockCounts[offerId] ?? 0));
        return {
          ...s,
          offerId,
          purchaseLimitPerUser: userLimit,
          purchasedByUser,
          remainingUserQuota: Math.max(0, userLimit - purchasedByUser),
          globalPurchased,
          remainingGlobalStock: globalLimit !== undefined ? Math.max(0, globalLimit - globalPurchased) : null,
        };
      })
    : [];

  return {
    id: String(evRow.id),
    title: String(evRow.title ?? def.title ?? ""),
    subtitle: String(evRow.subtitle ?? def.subtitle ?? ""),
    bannerColor: String(evRow.banner_color ?? def.bannerColor ?? "#ff66c4"),
    startsAt: String(evRow.starts_at ?? def.startsAt ?? ""),
    endsAt: String(evRow.ends_at ?? def.endsAt ?? ""),
    enabled: Boolean(evRow.enabled),
    currencyId: String(evRow.currency_id ?? def.currencyId ?? "chroma_petals"),
    currencyName: String(evRow.currency_name ?? def.currencyName ?? "Cánh Hoa Sắc Quang"),
    serverNow: new Date(nowMs).toISOString(),
    points,
    currencyBalance,
    tasks,
    milestones,
    shopItems,
  };
}

async function fetchGuildRankingsData(admin: SupabaseClient, limit: number) {
  const { data: guildRows } = await admin
    .from("guilds")
    .select("*")
    .order("level", { ascending: false })
    .order("xp", { ascending: false })
    .order("weekly_contribution", { ascending: false })
    .limit(limit);
  if (!guildRows || guildRows.length === 0) return [];
  const guildIds = guildRows.map((g) => String(g.id));
  const { data: members } = await admin
    .from("guild_members")
    .select("guild_id")
    .in("guild_id", guildIds);
  const countMap = new Map<string, number>();
  for (const m of members ?? []) {
    const gid = String(m.guild_id);
    countMap.set(gid, (countMap.get(gid) ?? 0) + 1);
  }
  return guildRows.map((g, idx) => {
    const level = Math.max(1, Number(g.level ?? 1));
    return {
      rank: idx + 1,
      guildId: String(g.id),
      name: String(g.name),
      tag: String(g.tag),
      emblem: isRec(g.emblem) ? g.emblem : DEFAULT_EMBLEM,
      level,
      xp: Number(g.xp ?? 0),
      weeklyContribution: Number(g.weekly_contribution ?? 0),
      memberCount: countMap.get(String(g.id)) ?? 1,
      maxMembers: 20 + (level - 1) * 2,
    };
  });
}

export async function handlePublicLiveRoutes(ctx: {
  req: Request;
  url: URL;
  path: string;
  admin: SupabaseClient;
  pub: SupabaseClient;
  cors: Record<string, string>;
}): Promise<Response | null> {
  const { req, url, path, admin, pub, cors } = ctx;

  if (req.method === "GET" && path === "/api/guilds/rankings") {
    const rawLimit = Number(url.searchParams.get("limit") ?? 25);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 25;
    const rankings = await fetchGuildRankingsData(admin, limit);
    return jResp(200, { rankings }, cors);
  }

  if (req.method === "GET" && path === "/api/guilds") {
    const q = (url.searchParams.get("q") ?? url.searchParams.get("query") ?? "").trim().toLowerCase();
    const joinMode = url.searchParams.get("joinMode");
    const limitRaw = Number(url.searchParams.get("limit") ?? 25);
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(100, Math.floor(limitRaw))) : 25;
    let query = admin.from("guilds").select("*").order("level", { ascending: false }).limit(100);
    if (joinMode === "open" || joinMode === "approval" || joinMode === "invite_only") {
      query = query.eq("join_mode", joinMode);
    }
    const { data: rows } = await query;
    const filtered = (rows ?? []).filter((g) =>
      !q || String(g.name).toLowerCase().includes(q) || String(g.tag).toLowerCase().includes(q)
    ).slice(0, limit);
    const gIds = filtered.map((g) => String(g.id));
    const { data: mems } = gIds.length
      ? await admin.from("guild_members").select("guild_id").in("guild_id", gIds)
      : { data: [] };
    const counts = new Map<string, number>();
    for (const m of mems ?? []) counts.set(String(m.guild_id), (counts.get(String(m.guild_id)) ?? 0) + 1);
    return jResp(200, {
      guilds: filtered.map((g) => computeGuildSummary(g as Record<string, unknown>, counts.get(String(g.id)) ?? 1, null)),
    }, cors);
  }

  const guildDetailMatch = /^\/api\/guilds\/([A-Za-z0-9_-]{1,64})$/.exec(path);
  if (req.method === "GET" && guildDetailMatch && guildDetailMatch[1] !== "me" && guildDetailMatch[1] !== "rankings") {
    const guildId = decodeURIComponent(guildDetailMatch[1]);
    const { data: guildRow } = await admin.from("guilds").select("*").eq("id", guildId).maybeSingle();
    if (!guildRow) return jResp(404, { error: "Không tìm thấy bang hội.", code: "guild_not_found" }, cors);
    const { data: memberRows } = await admin
      .from("guild_members")
      .select("*")
      .eq("guild_id", guildId)
      .order("joined_at", { ascending: true });
    const uIds = (memberRows ?? []).map((m) => String(m.user_id));
    const { data: profs } = uIds.length
      ? await admin.from("profiles").select("id, username").in("id", uIds)
      : { data: [] };
    const nameMap = new Map((profs ?? []).map((p) => [String(p.id), String(p.username)]));
    const level = Math.max(1, Number(guildRow.level ?? 1));
    const summary = computeGuildSummary(
      guildRow as Record<string, unknown>,
      memberRows?.length ?? 1,
      nameMap.get(String(guildRow.leader_id)) ?? null
    );
    return jResp(200, {
      guild: summary,
      members: (memberRows ?? []).map((m) => ({
        guildId: String(m.guild_id),
        userId: String(m.user_id),
        username: nameMap.get(String(m.user_id)) ?? "Hero",
        role: String(m.role),
        contributionXp: Number(m.contribution_xp ?? 0),
        contributionGold: Number(m.contribution_gold ?? 0),
        dailyWithdrawCount: Number(m.daily_withdraw_count ?? 0),
        dailyWithdrawGold: Number(m.daily_withdraw_gold ?? 0),
        withdrawResetDate: String(m.withdraw_reset_date ?? ""),
        joinedAt: String(m.joined_at ?? ""),
      })),
      buffs: guildBuffsForLevel(level),
      levelInfo: { level, xpRequired: 500 * level, maxMembers: summary.maxMembers, vaultCapacity: summary.vaultCapacity },
      myRole: null,
    }, cors);
  }

  if (req.method === "GET" && path === "/api/leaderboard") {
    const rawLimit = Number(url.searchParams.get("limit") ?? 25);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, Math.floor(rawLimit))) : 25;
    const nowMs = Date.now();
    const cached = leaderboardCache.get(limit);
    if (cached && nowMs < cached.expiresAt) {
      return jResp(200, cached.payload, cors);
    }
    const [{ data: saves }, guilds] = await Promise.all([
      admin.from("player_saves").select("user_id, save_json").eq("character_slot", 1).limit(200),
      fetchGuildRankingsData(admin, limit),
    ]);
    const userIds = (saves ?? []).map((s) => String(s.user_id));
    const [{ data: profs }, { data: gmems }] = userIds.length
      ? await Promise.all([
          admin.from("profiles").select("id, username").in("id", userIds),
          admin.from("guild_members").select("user_id, guild_id").in("user_id", userIds),
        ])
      : [{ data: [] }, { data: [] }];
    const gIds = Array.from(new Set((gmems ?? []).map((m) => String(m.guild_id))));
    const { data: gTags } = gIds.length
      ? await admin.from("guilds").select("id, tag").in("id", gIds)
      : { data: [] };
    const tagByGuild = new Map((gTags ?? []).map((g) => [String(g.id), String(g.tag)]));
    const tagByUser = new Map((gmems ?? []).map((m) => [String(m.user_id), tagByGuild.get(String(m.guild_id))]));
    const nameMap = new Map((profs ?? []).map((p) => [String(p.id), String(p.username)]));

    const players = (saves ?? [])
      .map((row) => {
        const sv = isRec(row.save_json) ? row.save_json : {};
        const pl = isRec(sv.player) ? sv.player : {};
        const ch = isRec(sv.character) ? sv.character : {};
        const uid = String(row.user_id);
        const username = String(ch.name ?? pl.name ?? nameMap.get(uid) ?? "").trim() || (nameMap.get(uid) ?? "Hero");
        const level = Math.max(1, Math.min(100, Math.floor(Number(pl.level ?? 1) || 1)));
        const stats = isRec(sv.stats) ? sv.stats : {};
        const kills = Math.max(0, Number(stats.kills ?? 0) || 0);
        const score = level * 1000 + kills * 10 + Math.max(0, Math.floor(Number(pl.gold ?? 0) || 0));
        return {
          userId: uid,
          username,
          classId: String(sv.classId ?? pl.classId ?? "prism_knight"),
          level,
          score,
          metricLabel: "Điểm",
          serverName: "Aethel-1 · Khởi Nguyên",
          ...(tagByUser.get(uid) ? { guildTag: tagByUser.get(uid) } : {}),
        };
      })
      .sort((a, b) => b.level - a.level || b.score - a.score || a.username.localeCompare(b.username, "en"))
      .slice(0, limit)
      .map((p, idx) => ({ rank: idx + 1, ...p }));

    const payload = { players, guilds, updatedAt: new Date().toISOString() };
    leaderboardCache.set(limit, { expiresAt: Date.now() + LEADERBOARD_CACHE_TTL_MS, payload });
    return jResp(200, payload, cors);
  }

  if (req.method === "GET" && path === "/api/giftcodes/public") {
    const nowMs = Date.now();
    if (publicGiftCodesCache && nowMs < publicGiftCodesCache.expiresAt) {
      return jResp(200, { codes: publicGiftCodesCache.codes }, cors);
    }
    const { data: rows, error } = await admin
      .from("gift_codes")
      .select("*")
      .eq("disabled", false)
      .limit(50);
    if (error) return jResp(503, { error: "Không tải được danh sách Gift Code." }, cors);
    const codes = (rows ?? [])
      .filter((c) => {
        if (String(c.campaign ?? "").toLowerCase() !== "public") return false;
        if (Number(c.used_count ?? 0) >= Number(c.max_total_uses ?? 0)) return false;
        if (c.starts_at && Date.parse(String(c.starts_at)) > nowMs) return false;
        if (c.expires_at && Date.parse(String(c.expires_at)) <= nowMs) return false;
        return true;
      })
      .map((c) => {
        const rewards = isRec(c.rewards) ? c.rewards : {};
        const parts: string[] = [];
        const gold = Number(rewards.gold ?? 0);
        if (gold > 0) parts.push(`${gold.toLocaleString("vi-VN")} Vàng`);
        if (Array.isArray(rewards.items)) {
          for (const it of rewards.items) {
            if (isRec(it) && it.defId) parts.push(`${String(it.defId)} ×${Math.max(1, Number(it.qty ?? 1))}`);
          }
        }
        const maxUses = Number(c.max_total_uses ?? 1);
        const used = Number(c.used_count ?? 0);
        const remaining = Math.max(0, maxUses - used);
        return {
          code: String(c.code),
          campaign: String(c.campaign),
          description: "Mã quà tặng công khai — nhập trong [N] Sự Kiện hoặc [O] Điểm Danh.",
          rewardsText: parts.join(" · ") || "Quà sự kiện",
          minLevel: Number(c.min_level ?? 1),
          minAccountAgeHours: Number(c.min_account_age_hours ?? 0),
          expiresAt: c.expires_at ?? null,
          remainingUses: remaining,
          maxTotalUses: maxUses,
          status: remaining <= Math.max(5, Math.floor(maxUses * 0.2)) ? "limited" : "active",
        };
      });
    publicGiftCodesCache = { expiresAt: Date.now() + GIFTCODES_PUBLIC_CACHE_TTL_MS, codes };
    return jResp(200, { codes }, cors);
  }

  if (req.method === "GET" && path === "/api/events/active") {
    const nowMs = Date.now();
    let evRows: Array<Record<string, unknown>>;
    if (liveEventsCache && nowMs < liveEventsCache.expiresAt) {
      evRows = liveEventsCache.rows;
    } else {
      const { data, error } = await admin
        .from("live_events")
        .select("*")
        .eq("enabled", true)
        .order("starts_at", { ascending: true });
      if (error) return jResp(503, { error: "Không tải được sự kiện trực tuyến." }, cors);
      evRows = (data ?? []) as Array<Record<string, unknown>>;
      liveEventsCache = { expiresAt: Date.now() + LIVE_EVENTS_CACHE_TTL_MS, rows: evRows };
    }

    const activeRows = evRows.filter((ev) => {
      const s = Date.parse(String(ev.starts_at));
      const e = Date.parse(String(ev.ends_at));
      return Number.isFinite(s) && Number.isFinite(e) && s <= nowMs && nowMs <= e;
    });

    const authHeader = req.headers.get("authorization") ?? "";
    const bearer = /^Bearer\s+(.+)$/i.exec(authHeader)?.[1]?.trim() ?? "";
    let uid: string | null = null;
    if (bearer && activeRows.length > 0) {
      const { data: uData } = await pub.auth.getUser(bearer).catch(() => ({ data: { user: null } }));
      if (uData?.user?.id) uid = uData.user.id;
    }

    const progressMap = new Map<string, Record<string, unknown>>();
    if (uid && activeRows.length > 0) {
      const evIds = activeRows.map((e) => String(e.id));
      const { data: progRows } = await admin
        .from("player_event_progress")
        .select("*")
        .eq("user_id", uid)
        .in("event_id", evIds);
      for (const p of progRows ?? []) {
        progressMap.set(String(p.event_id), p as Record<string, unknown>);
      }
    }

    const events = activeRows.map((ev) =>
      buildActiveEventView(ev as Record<string, unknown>, progressMap.get(String(ev.id)) ?? null, nowMs)
    );
    return jResp(200, { events }, cors);
  }

  if (req.method === "GET" && path === "/api/items/overrides") {
    const { data, error } = await admin.from("item_catalog_overrides").select("*").limit(500);
    return jResp(200, { overrides: !error && Array.isArray(data) ? data : [] }, cors);
  }

  if (req.method === "POST" && path === "/api/auth/check-name") {
    const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
    const raw = typeof body?.name === "string" ? body.name.normalize("NFC").trim().replace(/ +/g, " ") : "";
    const key = foldCharKey(raw);
    if (raw.length < 2) return jResp(200, { ok: false, reason: "TOO_SHORT" }, cors);
    if (raw.length > 12) return jResp(200, { ok: false, reason: "TOO_LONG" }, cors);
    if (RESERVED_NAMES.has(key)) return jResp(200, { ok: false, reason: "RESERVED" }, cors);
    const authHeader = req.headers.get("authorization") ?? "";
    const bearer = /^Bearer\s+(.+)$/i.exec(authHeader)?.[1]?.trim() ?? "";
    let uid: string | null = null;
    if (bearer) {
      const { data: uData } = await pub.auth.getUser(bearer).catch(() => ({ data: { user: null } }));
      if (uData?.user?.id) uid = uData.user.id;
    }
    const { data: saves } = await admin.from("player_saves").select("user_id, save_json").limit(500);
    for (const s of saves ?? []) {
      if (uid && String(s.user_id) === uid) continue;
      const sv = isRec(s.save_json) ? s.save_json : {};
      const ch = isRec(sv.character) ? sv.character : {};
      const pl = isRec(sv.player) ? sv.player : {};
      const existingName = String(ch.name ?? pl.name ?? "");
      if (existingName && foldCharKey(existingName) === key) {
        return jResp(200, { ok: false, reason: "TAKEN" }, cors);
      }
    }
    return jResp(200, { ok: true }, cors);
  }

  return null;
}

export async function handleAuthenticatedLiveRoutes(ctx: {
  req: Request;
  url: URL;
  path: string;
  admin: SupabaseClient;
  user: { id: string };
  username: string;
  cors: Record<string, string>;
}): Promise<Response | null> {
  const { req, url, path, admin, user, username, cors } = ctx;
  const nowMs = Date.now();

  // Phase 7 Mailbox: /api/mail*
  if (req.method === "GET" && path === "/api/mail") {
    const includeExp = url.searchParams.get("includeExpired") === "1" || url.searchParams.get("includeExpired") === "true";
    const { data: rows, error } = await admin
      .from("player_mailbox")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) return jResp(503, { error: "Không tải được Hòm Thư." }, cors);
    const mails = (rows ?? [])
      .map((r) => mapPlayerMailToClientView(r as Record<string, unknown>, nowMs))
      .filter((m) => includeExp || !m.isExpired);
    return jResp(200, {
      mails,
      unreadCount: mails.filter((m) => !m.isExpired && !m.isRead).length,
      claimableCount: mails.filter((m) => !m.isExpired && m.hasUnclaimedRewards).length,
      serverNow: new Date(nowMs).toISOString(),
    }, cors);
  }

  if (req.method === "POST" && path === "/api/mail/claim-all") {
    const idem = req.headers.get("idempotency-key") ?? "";
    if (!UUID_RE.test(idem)) return jResp(400, { error: "Idempotency-Key phải là UUID hợp lệ." }, cors);
    const body = (await req.json().catch(() => ({}))) as { slot?: unknown };
    const slot = Number.isInteger(Number(body?.slot ?? 1)) ? Math.max(1, Math.min(3, Number(body?.slot ?? 1))) : 1;
    const reqHash = await sha256Hex(`mail_claim_all:${slot}`);
    const { data, error } = await admin.rpc("claim_all_player_mail_atomic", {
      p_user_id: user.id,
      p_character_slot: slot,
      p_idempotency_key: idem,
      p_request_hash: reqHash,
      p_stackable_def_ids: STACKABLE_DEF_IDS,
    });
    if (error) {
      const low = error.message.toLowerCase();
      if (low.includes("save_not_found")) return jResp(404, { error: "Chưa có dữ liệu nhân vật Cloud để nhận quà." }, cors);
      if (low.includes("idempotency_key_reused")) return jResp(409, { error: "Idempotency-Key đã được dùng." }, cors);
      return jResp(500, { error: error.message }, cors);
    }
    const out = isRec(data) ? { ...data } : {};
    if (Array.isArray(out.results)) {
      out.results = out.results.map((r) =>
        isRec(r) && isRec(r.mail) ? { ...r, mail: mapPlayerMailToClientView(r.mail, nowMs) } : r
      );
    }
    return jResp(200, out, cors);
  }

  const p7MailMatch = /^\/api\/mail\/([^/]+)\/(read|claim)$/.exec(path);
  if (req.method === "POST" && p7MailMatch) {
    const mailId = decodeURIComponent(p7MailMatch[1]);
    if (!UUID_RE.test(mailId)) return jResp(400, { error: "Mã thư không hợp lệ." }, cors);
    if (p7MailMatch[2] === "read") {
      const { data, error } = await admin.rpc("mark_player_mail_read", {
        p_user_id: user.id,
        p_mail_id: mailId,
      });
      if (error || !isRec(data)) {
        return jResp(404, { error: error?.message ?? "Không tìm thấy thư." }, cors);
      }
      return jResp(200, { mail: mapPlayerMailToClientView(data, nowMs) }, cors);
    }
    const idem = req.headers.get("idempotency-key") ?? "";
    if (!UUID_RE.test(idem)) return jResp(400, { error: "Idempotency-Key phải là UUID hợp lệ." }, cors);
    const body = (await req.json().catch(() => ({}))) as { slot?: unknown };
    const slot = Number.isInteger(Number(body?.slot ?? 1)) ? Math.max(1, Math.min(3, Number(body?.slot ?? 1))) : 1;
    const reqHash = await sha256Hex(`mail_claim:${mailId}:${slot}`);
    const { data, error } = await admin.rpc("claim_player_mail_atomic", {
      p_user_id: user.id,
      p_mail_id: mailId,
      p_character_slot: slot,
      p_idempotency_key: idem,
      p_request_hash: reqHash,
      p_stackable_def_ids: STACKABLE_DEF_IDS,
    });
    if (error || !isRec(data)) {
      const msg = error?.message ?? "Không thể nhận quà.";
      const low = msg.toLowerCase();
      if (low.includes("already_claimed")) return jResp(409, { error: "Thư này đã được nhận hết quà." }, cors);
      if (low.includes("not_found")) return jResp(404, { error: "Không tìm thấy thư hoặc dữ liệu nhân vật." }, cors);
      if (low.includes("expired")) return jResp(410, { error: "Thư đã hết hạn." }, cors);
      return jResp(400, { error: msg }, cors);
    }
    return jResp(200, {
      ...data,
      ...(isRec(data.mail) ? { mail: mapPlayerMailToClientView(data.mail, nowMs) } : {}),
    }, cors);
  }

  // Unified Legacy + Phase 7 Mailbox UI bridge (/api/mailbox*)
  if (req.method === "GET" && path === "/api/mailbox") {
    const nowIso = new Date(nowMs).toISOString();
    const [{ data: legacyRows }, { data: p7Rows }, { data: logRows }] = await Promise.all([
      admin
        .from("mailbox_messages")
        .select("*")
        .eq("recipient_user_id", user.id)
        .is("deleted_at", null)
        .gt("expires_at", nowIso)
        .order("created_at", { ascending: false })
        .limit(100),
      admin
        .from("player_mailbox")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100),
      admin
        .from("mailbox_claim_logs")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    const p7Messages = (p7Rows ?? [])
      .filter((r) => !r.expires_at || Date.parse(String(r.expires_at)) > nowMs)
      .map((r) => mapPlayerMailToLegacyMessage(r as Record<string, unknown>, nowMs));
    const legacyMessages = (legacyRows ?? []).map((r) => mapLegacyMailRow(r as Record<string, unknown>));
    const messages = [...p7Messages, ...legacyMessages].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
    const history = (logRows ?? []).map((h) => ({
      id: h.id,
      mailId: h.mail_id,
      userId: h.user_id,
      idempotencyKey: h.idempotency_key,
      claimedAttachments: Array.isArray(h.claimed_attachments) ? h.claimed_attachments : [],
      remainingAttachments: Array.isArray(h.remaining_attachments) ? h.remaining_attachments : [],
      status: h.status,
      createdAt: h.created_at,
    }));
    return jResp(200, {
      messages,
      unreadCount: messages.filter((m) => !m.isRead).length,
      unclaimedCount: messages.filter((m) => !m.claimedAt && m.attachments.length > 0).length,
      maxMessages: 200,
      retentionDays: 14,
      history,
    }, cors);
  }

  if (req.method === "POST" && path === "/api/mailbox/claim-all") {
    const idem = req.headers.get("idempotency-key") ?? "";
    if (!UUID_RE.test(idem)) return jResp(400, { error: "Idempotency-Key phải là UUID hợp lệ." }, cors);
    const reqHash = await sha256Hex("mailbox_claim_all");
    const { data, error } = await admin.rpc("claim_all_player_mail_atomic", {
      p_user_id: user.id,
      p_character_slot: 1,
      p_idempotency_key: idem,
      p_request_hash: reqHash,
      p_stackable_def_ids: STACKABLE_DEF_IDS,
    });
    if (error || !isRec(data)) {
      return jResp(400, { error: error?.message ?? "Không thể nhận toàn bộ quà." }, cors);
    }
    const results = Array.isArray(data.results) ? data.results.filter(isRec) : [];
    return jResp(200, {
      claimedCount: Number(data.claimedMailCount ?? 0),
      partialCount: Number(data.partialMailCount ?? 0),
      results: results.map((r) => ({
        mail: isRec(r.mail) ? mapPlayerMailToLegacyMessage(r.mail, nowMs) : null,
        status: r.partialClaim ? "partial_inventory_full" : "claimed",
        claimedAttachments: [],
        remainingAttachments: [],
      })),
      save: data.save,
      version: Number(data.version ?? 1),
      updatedAt: new Date(nowMs).toISOString(),
    }, cors);
  }

  const legacyReadMatch = /^\/api\/mailbox\/([A-Za-z0-9-]+)\/read$/.exec(path);
  if (req.method === "POST" && legacyReadMatch) {
    const mailId = legacyReadMatch[1];
    const { data: p7Row } = await admin
      .from("player_mailbox")
      .select("id")
      .eq("id", mailId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (p7Row?.id) {
      const { data } = await admin.rpc("mark_player_mail_read", { p_user_id: user.id, p_mail_id: mailId });
      if (isRec(data)) return jResp(200, { mail: mapPlayerMailToLegacyMessage(data, nowMs) }, cors);
    }
    const { data: updated } = await admin
      .from("mailbox_messages")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("id", mailId)
      .eq("recipient_user_id", user.id)
      .is("deleted_at", null)
      .select("*")
      .maybeSingle();
    if (!updated) return jResp(404, { error: "Không tìm thấy thư." }, cors);
    return jResp(200, { mail: mapLegacyMailRow(updated as Record<string, unknown>) }, cors);
  }

  const legacyClaimMatch = /^\/api\/mailbox\/([A-Za-z0-9-]+)\/claim$/.exec(path);
  if (req.method === "POST" && legacyClaimMatch) {
    const mailId = legacyClaimMatch[1];
    const idem = req.headers.get("idempotency-key") ?? "";
    if (!UUID_RE.test(idem)) return jResp(400, { error: "Idempotency-Key phải là UUID hợp lệ." }, cors);
    const reqHash = await sha256Hex(`legacy_claim:${mailId}`);
    const { data, error } = await admin.rpc("claim_player_mail_atomic", {
      p_user_id: user.id,
      p_mail_id: mailId,
      p_character_slot: 1,
      p_idempotency_key: idem,
      p_request_hash: reqHash,
      p_stackable_def_ids: STACKABLE_DEF_IDS,
    });
    if (error || !isRec(data) || !isRec(data.mail)) {
      return jResp(404, { error: error?.message ?? "Thư không tồn tại hoặc không hỗ trợ nhận tại Edge." }, cors);
    }
    const mapped = mapPlayerMailToLegacyMessage(data.mail, nowMs);
    return jResp(200, {
      mail: mapped,
      status: data.partialClaim ? "partial_inventory_full" : "claimed",
      claimedAttachments: mapped.attachments.filter((a) => a.claimed),
      remainingAttachments: mapped.attachments.filter((a) => !a.claimed),
      save: data.save,
      version: Number(data.version ?? 1),
      updatedAt: new Date(nowMs).toISOString(),
    }, cors);
  }

  // Phase 7 Attendance: GET /api/attendance & POST /api/attendance/claim
  async function loadPlayerClassAndGold(slot: number, overrideClassId?: string) {
    const { data: svRow } = await admin
      .from("player_saves")
      .select("save_json")
      .eq("user_id", user.id)
      .eq("character_slot", slot)
      .maybeSingle();
    const sv = svRow && isRec(svRow.save_json) ? svRow.save_json : {};
    const pl = isRec(sv.player) ? sv.player : {};
    const rawClass = overrideClassId || String(sv.classId ?? pl.classId ?? "prism_knight");
    const classId = VALID_ATTENDANCE_CLASSES.has(rawClass) ? rawClass : "prism_knight";
    const playerGold = typeof pl.gold === "number" && Number.isFinite(pl.gold) ? Math.max(0, Math.floor(pl.gold)) : undefined;
    return { classId, playerGold };
  }

  function buildAttStatus(snapshot: Record<string, unknown>, classId: string, playerGold?: number) {
    const claimsRaw = Array.isArray(snapshot.claims) ? snapshot.claims.filter(isRec) : [];
    const claimsByDay = new Map<number, Record<string, unknown>>();
    for (const c of claimsRaw) claimsByDay.set(Number(c.dayIndex), c);
    const unlockedDayIndex = Math.max(1, Math.min(7, Number(snapshot.unlockedDayIndex ?? 1)));
    const days = [];
    for (let d = 1; d <= ATT_TOTAL_DAYS; d++) {
      const rew = resolveAttReward(d, classId);
      const claim = claimsByDay.get(d);
      let status: string;
      let catchupCostGold = 0;
      if (claim) status = "claimed";
      else if (d > unlockedDayIndex) status = "locked_future";
      else if (d === unlockedDayIndex) status = "available";
      else if (unlockedDayIndex - d <= ATT_MAX_CATCHUP) {
        status = "catchup_available";
        catchupCostGold = ATT_COST_GOLD;
      } else status = "locked_future";

      days.push({
        dayIndex: d,
        title: rew.title,
        subtitle: rew.subtitle,
        isMilestone: rew.isMilestone,
        highlightRarity: rew.highlightRarity,
        status,
        catchupCostGold,
        rewards: { gold: rew.gold, items: rew.items },
        ...(claim
          ? {
              claimedAt: String(claim.createdAt ?? ""),
              claimKind: String(claim.claimKind ?? "daily"),
              claimedDateUtc7: String(claim.claimedDateUtc7 ?? ""),
              mailId: (claim.mailId ?? null) as string | null,
            }
          : {}),
      });
    }
    return {
      cycleId: String(snapshot.cycleId ?? "beginner_7d"),
      classId,
      startDateUtc7: String(snapshot.startDateUtc7 ?? getUtc7DateKey(nowMs)),
      serverDateUtc7: String(snapshot.serverDateUtc7 ?? getUtc7DateKey(nowMs)),
      serverNowIso: new Date(nowMs).toISOString(),
      nextResetAtUtc7Iso: new Date(getUtc7NextMidnightMs(nowMs)).toISOString(),
      msUntilNextReset: Math.max(0, getUtc7NextMidnightMs(nowMs) - nowMs),
      unlockedDayIndex,
      claimedCount: claimsRaw.length,
      totalDays: ATT_TOTAL_DAYS,
      catchupCostGold: ATT_COST_GOLD,
      maxCatchupDaysBehind: ATT_MAX_CATCHUP,
      ...(playerGold !== undefined ? { playerGold } : {}),
      days,
    };
  }

  if (req.method === "GET" && path === "/api/attendance") {
    const slot = Number(url.searchParams.get("slot") ?? 1);
    const cycleId = (url.searchParams.get("cycleId") ?? "beginner_7d").trim();
    if (!CYCLE_ID_RE.test(cycleId) || !Number.isInteger(slot) || slot < 1 || slot > 3) {
      return jResp(400, { error: "Tham số điểm danh không hợp lệ.", code: "INVALID_INPUT" }, cors);
    }
    const { classId, playerGold } = await loadPlayerClassAndGold(slot, url.searchParams.get("classId") ?? undefined);
    const { data: snap, error } = await admin.rpc("get_or_init_attendance_status", {
      p_user_id: user.id,
      p_cycle_id: cycleId,
    });
    if (error || !isRec(snap)) {
      return jResp(503, { error: error?.message ?? "Không tải được lịch điểm danh." }, cors);
    }
    return jResp(200, buildAttStatus(snap, classId, playerGold), cors);
  }

  if (req.method === "POST" && path === "/api/attendance/claim") {
    const idem = req.headers.get("idempotency-key") ?? "";
    if (!UUID_RE.test(idem)) {
      return jResp(400, { error: "Idempotency-Key phải là UUID hợp lệ.", code: "INVALID_IDEMPOTENCY_KEY" }, cors);
    }
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return jResp(400, { error: "Yêu cầu điểm danh không hợp lệ.", code: "INVALID_INPUT" }, cors);
    const slot = Number(body.slot ?? url.searchParams.get("slot") ?? 1);
    const dayIndex = Number(body.dayIndex);
    const kind = body.kind === "catchup" ? "catchup" : body.kind === "daily" ? "daily" : "";
    const cycleId = (typeof body.cycleId === "string" ? body.cycleId : "beginner_7d").trim();
    if (!kind || !Number.isInteger(dayIndex) || dayIndex < 1 || dayIndex > 7 || !Number.isInteger(slot) || slot < 1 || slot > 3) {
      return jResp(400, { error: "Tham số điểm danh không hợp lệ.", code: "INVALID_INPUT" }, cors);
    }
    const { classId, playerGold } = await loadPlayerClassAndGold(
      slot,
      typeof body.classId === "string" ? body.classId : undefined
    );
    const rew = resolveAttReward(dayIndex, classId);
    const cost = kind === "catchup" ? ATT_COST_GOLD : 0;
    const reqHash = await sha256Hex(JSON.stringify({ cycleId, dayIndex, kind, classId, slot }));
    const { data: out, error } = await admin.rpc("claim_attendance_day_atomic", {
      p_user_id: user.id,
      p_cycle_id: cycleId,
      p_day_index: dayIndex,
      p_claim_kind: kind,
      p_catchup_cost_gold: cost,
      p_rewards: { gold: rew.gold, items: rew.items },
      p_mail_title: `Quà Điểm Danh Ngày ${dayIndex} — ${rew.title}`,
      p_mail_body: `${rew.subtitle} (Ngày máy chủ UTC+7: ${getUtc7DateKey(nowMs)}).`,
      p_mail_expires_at: new Date(nowMs + ATT_MAIL_EXPIRY_DAYS * MS_PER_DAY).toISOString(),
      p_idempotency_key: idem,
      p_request_hash: reqHash,
      p_character_slot: slot,
      p_deliver_to_mailbox: true,
    });
    if (error || !isRec(out)) {
      const msg = error?.message ?? "Không thể nhận điểm danh.";
      const low = msg.toLowerCase();
      if (low.includes("insufficient_gold")) return jResp(400, { error: "Không đủ Vàng để điểm danh bù.", code: "INSUFFICIENT_GOLD" }, cors);
      if (low.includes("already_claimed")) return jResp(409, { error: "Bạn đã điểm danh ngày này rồi.", code: "ALREADY_CLAIMED" }, cors);
      if (low.includes("requires_catchup")) return jResp(409, { error: "Ngày đã qua chỉ có thể Điểm danh bù.", code: "REQUIRES_CATCHUP" }, cors);
      if (low.includes("locked_future")) return jResp(403, { error: "Chưa mở khóa phần thưởng ngày này.", code: "DAY_LOCKED_FUTURE" }, cors);
      return jResp(400, { error: msg, code: "INVALID_INPUT" }, cors);
    }
    const { data: snap } = await admin.rpc("get_or_init_attendance_status", {
      p_user_id: user.id,
      p_cycle_id: cycleId,
    });
    const nextSave = isRec(out.saveJson) ? out.saveJson : undefined;
    const nextGold = nextSave && isRec(nextSave.player) && typeof nextSave.player.gold === "number"
      ? nextSave.player.gold
      : playerGold;
    return jResp(200, {
      status: buildAttStatus(isRec(snap) ? snap : out, classId, nextGold),
      claim: out.claim,
      mailId: (out.mailId ?? null) as string | null,
      idempotentReplay: Boolean(out.idempotentReplay),
      ...(nextSave ? { save: nextSave, version: Number(out.saveVersion ?? 1), updatedAt: String(out.saveUpdatedAt ?? "") } : {}),
    }, cors);
  }

  // Phase 7 Events Claim & Shop
  const evClaimMatch = /^\/api\/events\/([^/]+)\/(tasks|milestones)\/([^/]+)\/claim$/.exec(path);
  if (req.method === "POST" && evClaimMatch) {
    const idem = req.headers.get("idempotency-key") ?? "";
    if (!UUID_RE.test(idem)) return jResp(400, { error: "Idempotency-Key phải là UUID hợp lệ.", code: "invalid_idempotency_key" }, cors);
    const eventId = decodeURIComponent(evClaimMatch[1]);
    const claimKind = evClaimMatch[2] === "tasks" ? "task" : "milestone";
    const targetId = decodeURIComponent(evClaimMatch[3]);
    const reqHash = await sha256Hex(`ev_claim:${eventId}:${claimKind}:${targetId}`);
    const { data, error } = await admin.rpc("claim_event_reward_atomic", {
      p_user_id: user.id,
      p_event_id: eventId,
      p_claim_kind: claimKind,
      p_target_id: targetId,
      p_idempotency_key: idem,
      p_request_hash: reqHash,
    });
    if (error || !isRec(data)) {
      const msg = error?.message ?? "Không thể nhận thưởng sự kiện.";
      const low = msg.toLowerCase();
      if (low.includes("not_found")) return jResp(404, { error: "Không tìm thấy sự kiện hoặc mục thưởng.", code: "not_found" }, cors);
      if (low.includes("already_claimed") || low.includes("not_completed") || low.includes("insufficient")) {
        return jResp(409, { error: msg, code: "event_claim_rejected" }, cors);
      }
      return jResp(400, { error: msg }, cors);
    }
    const grantedGold = Math.max(0, Number(data.grantedGold ?? 0));
    const grantedItems = Array.isArray(data.grantedItems) ? data.grantedItems : [];
    let delivery = isRec(data.delivery) ? data.delivery : null;
    if (!delivery && (grantedGold > 0 || grantedItems.length > 0)) {
      const { data: mailRes } = await admin.rpc("send_player_mail", {
        p_user_id: user.id,
        p_source_kind: "event",
        p_source_ref: `event:${eventId}:${claimKind}:${targetId}`,
        p_title: `[Sự Kiện] Phần thưởng ${claimKind === "task" ? "Nhiệm Vụ" : "Mốc"}`,
        p_body: `Phần thưởng từ sự kiện ${eventId} (${targetId}).`,
        p_attachments: { gold: grantedGold, items: grantedItems },
        p_expires_at: new Date(nowMs + 30 * MS_PER_DAY).toISOString(),
      });
      const mailId = isRec(mailRes) && isRec(mailRes.mail) ? String(mailRes.mail.id ?? "") : undefined;
      delivery = {
        deliveredVia: "mailbox",
        ...(mailId ? { mailId } : {}),
        bagAddedItems: [],
        mailboxItems: grantedItems,
        goldDelivered: grantedGold,
      };
      await admin.rpc("finalize_event_delivery_atomic", {
        p_user_id: user.id,
        p_idempotency_key: idem,
        p_delivery: delivery,
      });
    }
    return jResp(200, {
      ...data,
      delivery: delivery ?? { deliveredVia: "bag", bagAddedItems: [], mailboxItems: [], goldDelivered: 0 },
    }, cors);
  }

  const evShopMatch = /^\/api\/events\/([^/]+)\/shop\/([^/]+)\/buy$/.exec(path);
  if (req.method === "POST" && evShopMatch) {
    const idem = req.headers.get("idempotency-key") ?? "";
    if (!UUID_RE.test(idem)) return jResp(400, { error: "Idempotency-Key phải là UUID hợp lệ.", code: "invalid_idempotency_key" }, cors);
    const body = (await req.json().catch(() => ({}))) as { quantity?: unknown };
    const qty = Math.max(1, Math.min(99, Math.floor(Number(body?.quantity ?? 1) || 1)));
    const eventId = decodeURIComponent(evShopMatch[1]);
    const offerId = decodeURIComponent(evShopMatch[2]);
    const { data: svRow } = await admin
      .from("player_saves")
      .select("save_json")
      .eq("user_id", user.id)
      .eq("character_slot", 1)
      .maybeSingle();
    const pl = svRow && isRec(svRow.save_json) && isRec(svRow.save_json.player) ? svRow.save_json.player : {};
    const playerLevel = Math.max(1, Math.min(100, Math.floor(Number(pl.level ?? 1) || 1)));
    const reqHash = await sha256Hex(`ev_shop:${eventId}:${offerId}:${qty}:${playerLevel}`);
    const { data, error } = await admin.rpc("buy_event_shop_atomic", {
      p_user_id: user.id,
      p_event_id: eventId,
      p_offer_id: offerId,
      p_quantity: qty,
      p_player_level: playerLevel,
      p_idempotency_key: idem,
      p_request_hash: reqHash,
    });
    if (error || !isRec(data)) {
      const msg = error?.message ?? "Không thể mua vật phẩm sự kiện.";
      const low = msg.toLowerCase();
      if (low.includes("insufficient_event_currency")) return jResp(409, { error: "Không đủ xu sự kiện.", code: "insufficient_currency" }, cors);
      if (low.includes("limit") || low.includes("stock") || low.includes("level")) return jResp(409, { error: msg, code: "shop_rejected" }, cors);
      return jResp(400, { error: msg }, cors);
    }
    const itemId = String(data.itemId ?? "");
    const grantedQty = Math.max(1, Number(data.grantedQty ?? 1));
    let delivery = isRec(data.delivery) ? data.delivery : null;
    if (!delivery && itemId) {
      const items = [{ defId: itemId, qty: grantedQty }];
      const { data: mailRes } = await admin.rpc("send_player_mail", {
        p_user_id: user.id,
        p_source_kind: "event_shop",
        p_source_ref: `evshop:${eventId}:${offerId}:${idem}`,
        p_title: "[Cửa Hàng Sự Kiện] Vật phẩm đã đổi",
        p_body: `Bạn đã đổi thành công ${itemId} ×${grantedQty} tại cửa hàng sự kiện.`,
        p_attachments: { gold: 0, items },
        p_expires_at: new Date(nowMs + 30 * MS_PER_DAY).toISOString(),
      });
      const mailId = isRec(mailRes) && isRec(mailRes.mail) ? String(mailRes.mail.id ?? "") : undefined;
      delivery = {
        deliveredVia: "mailbox",
        ...(mailId ? { mailId } : {}),
        bagAddedItems: [],
        mailboxItems: items,
        goldDelivered: 0,
      };
      await admin.rpc("finalize_event_delivery_atomic", {
        p_user_id: user.id,
        p_idempotency_key: idem,
        p_delivery: delivery,
      });
    }
    return jResp(200, {
      ...data,
      delivery: delivery ?? { deliveredVia: "bag", bagAddedItems: [], mailboxItems: [], goldDelivered: 0 },
    }, cors);
  }

  // Phase 7 Gift Codes Redeem
  if (req.method === "POST" && path === "/api/giftcodes/redeem") {
    const idem = req.headers.get("idempotency-key") ?? "";
    if (!UUID_RE.test(idem)) {
      return jResp(400, { error: "Idempotency-Key phải là UUID hợp lệ.", errorCode: "GIFT_CODE_INVALID_INPUT" }, cors);
    }
    const body = (await req.json().catch(() => null)) as { code?: unknown; slot?: unknown } | null;
    const code = typeof body?.code === "string" ? body.code.trim() : "";
    const slot = Number.isInteger(Number(body?.slot ?? 1)) ? Math.max(1, Math.min(3, Number(body?.slot ?? 1))) : 1;
    const { data, error } = await admin.rpc("redeem_gift_code_atomic", {
      p_user_id: user.id,
      p_code: code,
      p_idempotency_key: idem,
      p_ip_or_key: "",
      p_character_slot: slot,
      p_player_level: null,
    });
    if (error || !isRec(data)) {
      return jResp(500, { error: error?.message ?? "Lỗi đổi mã quà tặng.", errorCode: "GIFT_CODE_SERVER_ERROR" }, cors);
    }
    if (data.ok === true) {
      publicGiftCodesCache = null;
      return jResp(200, data, cors);
    }
    const status = typeof data.statusCode === "number" ? data.statusCode : 400;
    return jResp(status, {
      error: String(data.message ?? "Không thể đổi mã quà tặng."),
      errorCode: String(data.errorCode ?? "GIFT_CODE_REJECTED"),
    }, cors);
  }

  // Server-authoritative Loot Pity & Roll
  if (req.method === "GET" && path === "/api/loot/pity") {
    const slot = Number(url.searchParams.get("slot") ?? 1);
    if (!Number.isInteger(slot) || slot < 1 || slot > 3) {
      return jResp(400, { error: "Ô nhân vật phải nằm trong 1–3." }, cors);
    }
    const { data } = await admin
      .from("player_loot_state")
      .select("pity_counters, total_rolls, updated_at")
      .eq("user_id", user.id)
      .eq("character_slot", slot)
      .maybeSingle();
    return jResp(200, {
      pityCounters: isRec(data?.pity_counters) ? data.pity_counters : {},
      totalRolls: Number(data?.total_rolls ?? 0),
      updatedAt: String(data?.updated_at ?? new Date(nowMs).toISOString()),
    }, cors);
  }

  if (req.method === "POST" && path === "/api/loot/roll") {
    const idem = req.headers.get("idempotency-key") ?? "";
    if (!UUID_RE.test(idem)) return jResp(400, { error: "Idempotency-Key phải là UUID hợp lệ." }, cors);
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return jResp(400, { error: "Yêu cầu loot không hợp lệ." }, cors);
    const slot = Number(body.slot ?? 1);
    const mapId = typeof body.mapId === "string" ? body.mapId : "map_plains";
    const sourceKind = typeof body.sourceKind === "string" ? body.sourceKind : "enemy";
    const sourceId = typeof body.sourceId === "string" ? body.sourceId : "slime";
    const luck = Math.max(0, Math.min(1, Number(body.luck ?? 0) || 0));
    const playerLevel = Math.max(1, Math.min(100, Math.floor(Number(body.playerLevel ?? 1) || 1)));
    const { data: state } = await admin
      .from("player_loot_state")
      .select("pity_counters")
      .eq("user_id", user.id)
      .eq("character_slot", slot)
      .maybeSingle();
    const counters: Record<string, number> = isRec(state?.pity_counters)
      ? { ...(state.pity_counters as Record<string, number>) }
      : {};
    const poolKey = `${mapId}:${sourceKind}`;
    const prev = Number(counters[poolKey] ?? 0);
    const hitRare = sourceKind === "boss" || (prev + 1 >= 15) || Math.random() < 0.08 + luck * 0.25;
    counters[poolKey] = hitRare ? 0 : prev + 1;
    const drops: Array<Record<string, unknown>> = [
      { itemId: Math.random() < 0.5 ? "mat_prism_shard" : "pot_hp_small", qty: sourceKind === "boss" ? 3 : 1, enhanceLevel: 0 },
    ];
    if (hitRare) {
      drops.push({ itemId: sourceKind === "boss" ? "mat_quartz_shard" : "pot_hp", qty: 1, enhanceLevel: 0, rarity: "rare" });
    }
    const goldBonus = Math.floor((sourceKind === "boss" ? 60 : 8) + playerLevel * 2);
    const reqHash = await sha256Hex(JSON.stringify({ slot, mapId, sourceKind, sourceId, playerLevel }));
    const { data, error } = await admin.rpc("commit_player_loot_roll", {
      p_user_id: user.id,
      p_character_slot: slot,
      p_idempotency_key: idem,
      p_request_hash: reqHash,
      p_map_id: mapId,
      p_source_kind: sourceKind,
      p_source_id: sourceId,
      p_next_pity_counters: counters,
      p_drops: drops,
      p_gold_bonus: goldBonus,
      p_luck: luck,
    });
    if (error || !isRec(data)) return jResp(400, { error: error?.message ?? "Lỗi roll loot." }, cors);
    return jResp(200, data, cors);
  }

  // Guild Membership & Creation
  if (req.method === "GET" && path === "/api/guilds/me") {
    const { data: myMem } = await admin.from("guild_members").select("*").eq("user_id", user.id).maybeSingle();
    if (!myMem) return jResp(200, { guild: null }, cors);
    const { data: guildRow } = await admin.from("guilds").select("*").eq("id", myMem.guild_id).maybeSingle();
    if (!guildRow) return jResp(200, { guild: null }, cors);
    const { data: mems } = await admin
      .from("guild_members")
      .select("*")
      .eq("guild_id", guildRow.id)
      .order("joined_at", { ascending: true });
    const uIds = (mems ?? []).map((m) => String(m.user_id));
    const { data: profs } = uIds.length ? await admin.from("profiles").select("id, username").in("id", uIds) : { data: [] };
    const nameMap = new Map((profs ?? []).map((p) => [String(p.id), String(p.username)]));
    const level = Math.max(1, Number(guildRow.level ?? 1));
    const summary = computeGuildSummary(
      guildRow as Record<string, unknown>,
      mems?.length ?? 1,
      nameMap.get(String(guildRow.leader_id)) ?? username
    );
    return jResp(200, {
      guild: summary,
      members: (mems ?? []).map((m) => ({
        guildId: String(m.guild_id),
        userId: String(m.user_id),
        username: nameMap.get(String(m.user_id)) ?? username,
        role: String(m.role),
        contributionXp: Number(m.contribution_xp ?? 0),
        contributionGold: Number(m.contribution_gold ?? 0),
        dailyWithdrawCount: Number(m.daily_withdraw_count ?? 0),
        dailyWithdrawGold: Number(m.daily_withdraw_gold ?? 0),
        withdrawResetDate: String(m.withdraw_reset_date ?? ""),
        joinedAt: String(m.joined_at ?? ""),
      })),
      buffs: guildBuffsForLevel(level),
      levelInfo: { level, xpRequired: 500 * level, maxMembers: summary.maxMembers, vaultCapacity: summary.vaultCapacity },
      myRole: String(myMem.role),
    }, cors);
  }

  if (req.method === "POST" && path === "/api/guilds") {
    const idem = req.headers.get("idempotency-key") ?? crypto.randomUUID();
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return jResp(400, { error: "Thiếu dữ liệu tạo bang hội." }, cors);
    const name = String(body.name ?? "").trim();
    const tag = String(body.tag ?? "").trim().toUpperCase();
    const joinMode = String(body.joinMode ?? "approval");
    const minLevel = Math.max(1, Math.min(100, Number(body.minLevel ?? 1) || 1));
    const motd = String(body.motd ?? "").trim();
    const emblem = isRec(body.emblem) ? body.emblem : DEFAULT_EMBLEM;
    const reqHash = await sha256Hex(JSON.stringify({ name, tag, joinMode, minLevel, motd }));
    const { data, error } = await admin.rpc("create_guild_atomic", {
      p_user_id: user.id,
      p_character_slot: 1,
      p_idempotency_key: idem,
      p_request_hash: reqHash,
      p_name: name,
      p_tag: tag,
      p_emblem: emblem,
      p_join_mode: joinMode,
      p_min_level: minLevel,
      p_motd: motd,
    });
    if (error || !isRec(data)) {
      return jResp(400, { error: error?.message ?? "Không thể tạo bang hội." }, cors);
    }
    return jResp(201, data, cors);
  }

  return null;
}
