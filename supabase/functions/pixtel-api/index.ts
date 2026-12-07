import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { handleAuthenticatedLiveRoutes, handlePublicLiveRoutes } from "./liveRoutes.ts";
import { handleAdminRoutes, handlePublicAdminRoutes } from "./adminRoutes.ts";

const DEFAULT_ORIGINS = [
  "https://pixtel.pages.dev",
  "https://trunglegit.github.io",
  "https://pixtel.gitlab.io",
  "https://pixtel.codeberg.page",
  "http://127.0.0.1:5173",
  "http://localhost:5173",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
];
const PREVIEW_ORIGIN_RE = /^https:\/\/[a-z0-9-]+\.pixtel\.pages\.dev$/i;

function isLoopbackOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      (host === "localhost" || host === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

const GAME_SERVERS = [
  { id: "aethel-1", name: "Aethel-1 · Khởi Nguyên", capacity: 50, onlinePlayers: 0, status: "available" },
  { id: "aethel-2", name: "Aethel-2 · Thạch Anh", capacity: 50, onlinePlayers: 0, status: "available" },
  { id: "aethel-3", name: "Aethel-3 · Hổ Phách", capacity: 50, onlinePlayers: 0, status: "available" },
  { id: "aethel-4", name: "Aethel-4 · Vô Sắc", capacity: 50, onlinePlayers: 0, status: "available" },
  { id: "aethel-5", name: "Aethel-5 · Tinh Vân", capacity: 50, onlinePlayers: 0, status: "available" },
] as const;

const PRESENCE_TTL_MS = 45_000;
const LIVE_SHARD_COUNTS_CACHE_TTL_MS = 5_000;
const COOP_ROOM_CODE_RE = /^[A-Za-z0-9_-]{2,16}$/;

let liveShardCountsCache: {
  expiresAt: number;
  value: { counts: Map<string, number>; total: number };
} | null = null;

async function loadLiveShardCounts(
  existingAdmin?: SupabaseClient,
): Promise<{ counts: Map<string, number>; total: number }> {
  const now = Date.now();
  if (liveShardCountsCache && now < liveShardCountsCache.expiresAt) {
    return liveShardCountsCache.value;
  }
  const counts = new Map<string, number>(GAME_SERVERS.map((s) => [s.id, 0]));
  try {
    const admin = existingAdmin ?? createClients().admin;
    const cutoffIso = new Date(now - PRESENCE_TTL_MS).toISOString();
    const { data, error } = await admin
      .from("player_online_presence")
      .select("server_id")
      .gt("last_seen_at", cutoffIso);
    if (error || !Array.isArray(data)) {
      return { counts, total: 0 };
    }
    let total = 0;
    for (const row of data) {
      const sid = typeof row.server_id === "string" ? row.server_id.trim() : "";
      if (counts.has(sid)) {
        counts.set(sid, (counts.get(sid) ?? 0) + 1);
        total += 1;
      }
    }
    const value = { counts, total };
    liveShardCountsCache = { expiresAt: Date.now() + LIVE_SHARD_COUNTS_CACHE_TTL_MS, value };
    return value;
  } catch {
    return { counts, total: 0 };
  }
}

const SUBSTRING_PROFANITY = [
  "nigg", "fagg", "fuck", "fuk", "shit", "bitch", "cunt", "dick", "cock",
  "pussy", "porn", "nazi", "hitler", "whore", "slut", "chode", "rape",
  "ditme", "duma", "dkm", "dmm", "vcl", "vkl", "concac", "cailon", "daubuoi",
];

const TOKEN_PROFANITY = new Set([
  "dit", "lon", "loz", "cac", "cak", "buoi", "deo", "dm", "dkm", "dmm", "vcl", "vkl", "vl", "cc", "cl", "chode",
]);

const MAX_SAVE_BYTES = 64 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const MAP_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

function allowedOriginsSet(): Set<string> {
  const extra = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set([...DEFAULT_ORIGINS, ...extra]);
}

function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return true;
  if (allowedOriginsSet().has(origin)) return true;
  if (isLoopbackOrigin(origin)) return true;
  return Deno.env.get("ALLOW_PREVIEW_ORIGINS") !== "false" && PREVIEW_ORIGIN_RE.test(origin);
}

function corsHeadersFor(req: Request): { headers: Record<string, string>; allowed: boolean } {
  const origin = req.headers.get("origin");
  const allowed = isOriginAllowed(origin);
  const headers: Record<string, string> = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, Idempotency-Key, X-Session-Lease, apikey, x-client-info",
    "Vary": "Origin",
  };
  if (origin && allowed) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return { headers, allowed };
}

function json(status: number, body: unknown, corsHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function normalizePath(url: URL): string {
  let path = url.pathname;
  if (path.startsWith("/functions/v1/pixtel-api")) {
    path = path.slice("/functions/v1/pixtel-api".length) || "/";
  } else if (path.startsWith("/pixtel-api")) {
    path = path.slice("/pixtel-api".length) || "/";
  }
  return path.startsWith("/") ? path : `/${path}`;
}

function escapeIlike(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function isProfaneToken(raw: string): boolean {
  const folded = raw
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[1!|]/g, "i")
    .replace(/3/g, "e")
    .replace(/0/g, "o")
    .replace(/4|@/g, "a")
    .replace(/\$|5/g, "s");
  const lettersOnly = folded.replace(/[^a-z0-9]/g, "");
  if (!lettersOnly) return false;
  if (SUBSTRING_PROFANITY.some((root) => lettersOnly.includes(root))) return true;
  const words = folded.split(/[^a-z0-9]+/).filter(Boolean);
  return words.some((w) => TOKEN_PROFANITY.has(w));
}

function isProfaneUsername(username: string): boolean {
  return isProfaneToken(username);
}

function sanitizeAndMaskChatText(raw: string): string {
  const cleaned = raw
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
  if (!cleaned) return "";
  return cleaned
    .split(/(\s+)/)
    .map((part) => (!/^\s+$/.test(part) && isProfaneToken(part) ? "***" : part))
    .join("");
}

function mapChatRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    channel: String(row.channel),
    serverId: String(row.server_id),
    mapId: String(row.map_id),
    instanceId: typeof row.instance_id === "string" ? row.instance_id : "cloud-1",
    senderId: String(row.sender_id),
    senderName: String(row.sender_name),
    ...(typeof row.recipient_name === "string" && row.recipient_name ? { recipientName: row.recipient_name } : {}),
    text: String(row.body ?? ""),
    sentAt: row.created_at ? new Date(String(row.created_at)).getTime() : Date.now(),
  };
}

function createClients() {
  const url = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const anonKey =
    Deno.env.get("SUPABASE_ANON_KEY") ||
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ||
    serviceKey;
  if (!url || !serviceKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Edge runtime.");
  }
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const pub = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { admin, pub };
}

async function ensureProfile(admin: SupabaseClient, user: { id: string; user_metadata?: Record<string, unknown> }): Promise<string> {
  const { data: existing } = await admin
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .maybeSingle();
  if (existing?.username) return existing.username;

  const rawMetaName = typeof user.user_metadata?.username === "string" ? user.user_metadata.username.trim() : "";
  const base = USERNAME_RE.test(rawMetaName) ? rawMetaName : `Hero_${user.id.replace(/-/g, "").slice(0, 8)}`;
  let chosen = base;
  const { data: conflict } = await admin
    .from("profiles")
    .select("id")
    .ilike("username", escapeIlike(chosen))
    .maybeSingle();
  if (conflict && conflict.id !== user.id) {
    chosen = `${base.slice(0, 14)}_${user.id.replace(/-/g, "").slice(0, 4)}`;
  }
  await admin.from("profiles").upsert({ id: user.id, username: chosen }, { onConflict: "id" });
  return chosen;
}

async function resolveRole(admin: SupabaseClient, userId: string): Promise<"player" | "moderator" | "admin" | "super_admin"> {
  const { data } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();
  const r = data?.role;
  if (r === "super_admin" || r === "admin" || r === "moderator") return r;
  return "player";
}

async function resolveActiveBan(
  admin: SupabaseClient,
  userId: string
): Promise<{ reason: string; expiresAt: string | null } | null> {
  const { data } = await admin
    .from("player_bans")
    .select("reason, expires_at, active")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data || !data.active) return null;
  if (data.expires_at && new Date(data.expires_at).getTime() <= Date.now()) return null;
  return { reason: data.reason, expiresAt: data.expires_at ?? null };
}

async function checkLeaseOrSupersede(
  admin: SupabaseClient,
  userId: string,
  suppliedLease: string | null
): Promise<boolean> {
  const clean = (suppliedLease ?? "").trim();
  if (!clean) return true;
  const { data } = await admin
    .from("account_session_leases")
    .select("lease_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data?.lease_id) return true;
  return data.lease_id === clean;
}

async function upsertLease(admin: SupabaseClient, userId: string): Promise<string> {
  const leaseId = crypto.randomUUID();
  await admin
    .from("account_session_leases")
    .upsert({ user_id: userId, lease_id: leaseId, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  return leaseId;
}

function isAllowedRedirect(raw: string): boolean {
  try {
    const u = new URL(raw);
    return isOriginAllowed(u.origin);
  } catch {
    return false;
  }
}

function mapMailRow(r: Record<string, unknown>) {
  return {
    id: r.id,
    recipientUserId: r.recipient_user_id,
    senderUserId: r.sender_user_id,
    senderName: r.sender_name,
    mailType: r.mail_type,
    subject: r.subject,
    body: r.body,
    attachments: Array.isArray(r.attachments) ? r.attachments : [],
    sourceType: r.source_type,
    sourceRef: r.source_ref,
    isRead: Boolean(r.is_read),
    readAt: r.read_at,
    claimedAt: r.claimed_at,
    expiresAt: r.expires_at,
    createdAt: r.created_at,
  };
}

Deno.serve(async (req: Request) => {
  const { headers: cors, allowed } = corsHeadersFor(req);
  if (req.method === "OPTIONS") {
    return allowed ? new Response(null, { status: 204, headers: cors }) : json(403, { error: "Origin is not allowed." }, cors);
  }
  if (!allowed) {
    return json(403, { error: "Origin is not allowed." }, cors);
  }

  const url = new URL(req.url);
  const path = normalizePath(url);

  if (req.method === "GET" && (path === "/" || path === "/healthz" || path === "/health")) {
    return json(200, { service: "pixtel-cloud-api", status: "ok", database: "supabase" }, cors);
  }
  if (req.method === "GET" && path === "/status") {
    const { total } = await loadLiveShardCounts();
    return json(200, { service: "pixtel-cloud-api", status: "ok", database: "supabase", onlinePlayers: total }, cors);
  }
  if (req.method === "GET" && (path === "/api/servers" || path === "/api/v1/servers")) {
    const { counts } = await loadLiveShardCounts();
    return json(200, {
      protocolVersion: 2,
      servers: GAME_SERVERS.map((s) => ({
        ...s,
        onlinePlayers: counts.get(s.id) ?? 0,
        kind: "online",
        authMode: "supabase",
      })),
    }, cors);
  }

  let clients: ReturnType<typeof createClients>;
  try {
    clients = createClients();
  } catch (err) {
    return json(503, { error: err instanceof Error ? err.message : "Supabase chưa sẵn sàng." }, cors);
  }
  const { admin, pub } = clients;

  try {
    const publicResp = await handlePublicLiveRoutes({ req, url, path, admin, pub, cors });
    if (publicResp) return publicResp;

    const publicAdminResp = await handlePublicAdminRoutes({ req, url, path, admin, cors });
    if (publicAdminResp) return publicAdminResp;

    // 1. Pre-auth: check username availability & profanity
    if (req.method === "POST" && path === "/api/auth/precheck") {
      const body = (await req.json().catch(() => null)) as { username?: unknown } | null;
      const username = typeof body?.username === "string" ? body.username.trim() : "";
      if (!USERNAME_RE.test(username)) {
        return json(200, {
          available: false,
          reason: "Tên hiển thị phải dài 3–20 ký tự, chỉ gồm chữ cái, số hoặc dấu gạch dưới _.",
        }, cors);
      }
      if (isProfaneUsername(username)) {
        return json(200, {
          available: false,
          reason: "Tên người chơi chứa từ ngữ không phù hợp. Hãy chọn tên lịch sự hơn.",
        }, cors);
      }
      const { data, error } = await admin
        .from("profiles")
        .select("id")
        .ilike("username", escapeIlike(username))
        .limit(1)
        .maybeSingle();
      if (error) {
        return json(503, { error: "Không thể kiểm tra tên người chơi lúc này." }, cors);
      }
      if (data) {
        return json(200, {
          available: false,
          reason: "Tên người chơi này đã có người sử dụng. Vui lòng chọn tên khác.",
        }, cors);
      }
      return json(200, { available: true }, cors);
    }

    // 2. Pre-auth: login by Username OR Email + Password
    if (req.method === "POST" && path === "/api/auth/login") {
      const body = (await req.json().catch(() => null)) as { identifier?: unknown; email?: unknown; password?: unknown } | null;
      const rawId = typeof body?.identifier === "string"
        ? body.identifier.trim()
        : typeof body?.email === "string"
          ? body.email.trim()
          : "";
      const password = typeof body?.password === "string" ? body.password : "";
      if (!rawId || !password) {
        return json(400, { error: "Vui lòng nhập tên người chơi/email và mật khẩu." }, cors);
      }

      let resolvedEmail = rawId.includes("@") ? rawId : "";
      if (!resolvedEmail) {
        if (!USERNAME_RE.test(rawId)) {
          return json(401, { error: "Tên người chơi, email hoặc mật khẩu chưa đúng." }, cors);
        }
        const { data: profile } = await admin
          .from("profiles")
          .select("id")
          .ilike("username", escapeIlike(rawId))
          .limit(1)
          .maybeSingle();
        if (!profile?.id) {
          return json(401, { error: "Tên người chơi, email hoặc mật khẩu chưa đúng." }, cors);
        }
        const { data: authUser, error: userErr } = await admin.auth.admin.getUserById(profile.id);
        if (userErr || !authUser.user?.email) {
          return json(401, { error: "Tên người chơi, email hoặc mật khẩu chưa đúng." }, cors);
        }
        resolvedEmail = authUser.user.email;
      }

      const { data: signInData, error: signInErr } = await pub.auth.signInWithPassword({
        email: resolvedEmail,
        password,
      });
      if (signInErr || !signInData.session || !signInData.user) {
        const msg = signInErr?.message?.toLowerCase() ?? "";
        if (msg.includes("email not confirmed")) {
          return json(401, {
            error: "Email chưa được xác nhận. Hãy kiểm tra hộp thư hoặc bấm 'Gửi lại email xác nhận'.",
          }, cors);
        }
        if (msg.includes("rate limit") || msg.includes("too many")) {
          return json(429, { error: "Bạn thử đăng nhập quá nhanh. Hãy chờ một lát." }, cors);
        }
        return json(401, { error: "Tên người chơi, email hoặc mật khẩu chưa đúng." }, cors);
      }

      const ban = await resolveActiveBan(admin, signInData.user.id);
      if (ban) {
        return json(403, {
          error: ban.expiresAt
            ? `Tài khoản đang bị tạm khóa tới ${ban.expiresAt}: ${ban.reason}`
            : `Tài khoản đã bị khóa vĩnh viễn: ${ban.reason}`,
        }, cors);
      }

      const username = await ensureProfile(admin, signInData.user);
      const role = await resolveRole(admin, signInData.user.id);
      const leaseId = await upsertLease(admin, signInData.user.id);
      return json(200, {
        session: signInData.session,
        account: {
          id: signInData.user.id,
          username,
          ...(role !== "player" ? { role } : {}),
          sessionLeaseId: leaseId,
        },
      }, cors);
    }

    // 3. Pre-auth: forgot password by Email OR Username (sends email reset link)
    if (req.method === "POST" && path === "/api/auth/forgot-password") {
      const body = (await req.json().catch(() => null)) as { identifier?: unknown; email?: unknown; redirectTo?: unknown } | null;
      const rawId = typeof body?.identifier === "string"
        ? body.identifier.trim()
        : typeof body?.email === "string"
          ? body.email.trim()
          : "";
      const rawRedirect = typeof body?.redirectTo === "string" ? body.redirectTo.trim() : "";
      const defaultSite = (Deno.env.get("PUBLIC_SITE_URL") ?? "https://pixtel.pages.dev/").trim() || "https://pixtel.pages.dev/";
      const redirectTo = isAllowedRedirect(rawRedirect) ? rawRedirect : defaultSite;
      if (!rawId) {
        return json(400, { error: "Vui lòng nhập email hoặc tên người chơi đã đăng ký." }, cors);
      }

      let resolvedEmail = rawId.includes("@") ? rawId : "";
      if (!resolvedEmail && USERNAME_RE.test(rawId)) {
        const { data: profile } = await admin
          .from("profiles")
          .select("id")
          .ilike("username", escapeIlike(rawId))
          .limit(1)
          .maybeSingle();
        if (profile?.id) {
          const { data: authUser } = await admin.auth.admin.getUserById(profile.id);
          if (authUser.user?.email) resolvedEmail = authUser.user.email;
        }
      }
      if (resolvedEmail) {
        const { error: resetErr } = await pub.auth.resetPasswordForEmail(resolvedEmail, { redirectTo });
        if (resetErr) {
          const low = resetErr.message.toLowerCase();
          if (low.includes("rate limit") || low.includes("too many")) {
            return json(429, { error: "Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại." }, cors);
          }
        }
      }
      return json(200, { ok: true }, cors);
    }

    const adminResp = await handleAdminRoutes({ req, url, path, admin, cors });
    if (adminResp) return adminResp;

    // All remaining routes require a verified Supabase Bearer JWT
    const authHeader = req.headers.get("authorization") ?? "";
    const token = /^Bearer\s+(.+)$/i.exec(authHeader)?.[1]?.trim() ?? "";
    if (!token) {
      return json(401, { error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.", code: "SESSION_INVALID" }, cors);
    }
    const { data: userData, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !userData.user) {
      return json(401, { error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.", code: "SESSION_INVALID" }, cors);
    }

    const user = userData.user;
    const ban = await resolveActiveBan(admin, user.id);
    if (ban) {
      return json(403, {
        error: ban.expiresAt
          ? `Tài khoản đang bị tạm khóa tới ${ban.expiresAt}: ${ban.reason}`
          : `Tài khoản đã bị khóa vĩnh viễn: ${ban.reason}`,
      }, cors);
    }

    const username = await ensureProfile(admin, user);
    const role = await resolveRole(admin, user.id);

    if (req.method === "GET" && path === "/api/me") {
      return json(200, { id: user.id, username, ...(role !== "player" ? { role } : {}) }, cors);
    }

    if (req.method === "POST" && path === "/api/session/claim") {
      const leaseId = await upsertLease(admin, user.id);
      return json(200, {
        id: user.id,
        username,
        ...(role !== "player" ? { role } : {}),
        sessionLeaseId: leaseId,
        kickedPrevious: false,
      }, cors);
    }

    if (req.method === "POST" && path === "/api/session/logout") {
      const suppliedLease = req.headers.get("x-session-lease")?.trim() ?? "";
      if (suppliedLease) {
        await Promise.all([
          admin
            .from("account_session_leases")
            .delete()
            .eq("user_id", user.id)
            .eq("lease_id", suppliedLease),
          admin
            .from("player_online_presence")
            .delete()
            .eq("user_id", user.id)
            .eq("lease_id", suppliedLease),
        ]);
      } else {
        await Promise.all([
          admin.from("account_session_leases").delete().eq("user_id", user.id),
          admin.from("player_online_presence").delete().eq("user_id", user.id),
        ]);
      }
      return json(200, { status: "logged_out" }, cors);
    }

    if (req.method === "POST" && path === "/api/presence/heartbeat") {
      const suppliedLease = req.headers.get("x-session-lease")?.trim() ?? "";
      const leaseOk = await checkLeaseOrSupersede(admin, user.id, suppliedLease || null);
      if (!leaseOk) {
        return json(409, {
          error: "Phiên đăng nhập này đã được thay thế bởi cửa sổ hoặc thiết bị mới.",
          code: "SESSION_SUPERSEDED",
        }, cors);
      }
      const body = (await req.json().catch(() => null)) as {
        serverId?: unknown;
        mapId?: unknown;
        coopRoomCode?: unknown;
      } | null;
      const serverId = typeof body?.serverId === "string" && body.serverId.trim()
        ? body.serverId.trim()
        : "aethel-1";
      if (!GAME_SERVERS.some((s) => s.id === serverId)) {
        return json(404, { error: "Không tìm thấy máy chủ công cộng." }, cors);
      }
      const rawMapId = typeof body?.mapId === "string" && body.mapId.trim()
        ? body.mapId.trim()
        : "town";
      if (!MAP_ID_RE.test(rawMapId)) {
        return json(400, { error: "Mã bản đồ không hợp lệ." }, cors);
      }
      const rawRoom = typeof body?.coopRoomCode === "string" ? body.coopRoomCode.trim().toUpperCase() : "";
      const coopRoomCode = rawRoom && COOP_ROOM_CODE_RE.test(rawRoom) ? rawRoom : null;
      const nowIso = new Date().toISOString();

      await Promise.all([
        admin.from("player_online_presence").upsert({
          user_id: user.id,
          username,
          server_id: serverId,
          map_id: rawMapId,
          coop_room_code: coopRoomCode,
          lease_id: suppliedLease,
          last_seen_at: nowIso,
        }, { onConflict: "user_id" }),
        ...(suppliedLease
          ? [
              admin
                .from("account_session_leases")
                .update({ updated_at: nowIso })
                .eq("user_id", user.id)
                .eq("lease_id", suppliedLease),
            ]
          : []),
      ]);
      return json(200, { ok: true, serverId, mapId: rawMapId, lastSeenAt: nowIso }, cors);
    }

    if (req.method === "POST" && path === "/api/presence/leave") {
      const body = (await req.json().catch(() => null)) as { leaseId?: unknown } | null;
      const bodyLease = typeof body?.leaseId === "string" ? body.leaseId.trim() : "";
      const suppliedLease = req.headers.get("x-session-lease")?.trim() || bodyLease;
      if (suppliedLease) {
        await admin
          .from("player_online_presence")
          .delete()
          .eq("user_id", user.id)
          .eq("lease_id", suppliedLease);
      } else {
        await admin.from("player_online_presence").delete().eq("user_id", user.id);
      }
      return json(200, { ok: true }, cors);
    }

    // Cloud Save GET / PUT / import-local
    if (path === "/api/save" && req.method === "GET") {
      const slot = Number(url.searchParams.get("slot") ?? 1);
      if (!Number.isInteger(slot) || slot < 1 || slot > 3) {
        return json(400, { error: "Ô nhân vật phải nằm trong khoảng 1–3." }, cors);
      }
      const { data: saveRow, error: saveErr } = await admin
        .from("player_saves")
        .select("save_json, version, updated_at")
        .eq("user_id", user.id)
        .eq("character_slot", slot)
        .maybeSingle();
      if (saveErr) {
        return json(503, { error: "Không đọc được dữ liệu save cloud." }, cors);
      }
      return json(200, saveRow
        ? { save: saveRow.save_json, version: saveRow.version, updatedAt: saveRow.updated_at }
        : { save: null, version: 0, updatedAt: null }, cors);
    }

    if (
      (path === "/api/save" && req.method === "PUT") ||
      (path === "/api/save/import-local" && req.method === "POST")
    ) {
      const suppliedLease = req.headers.get("x-session-lease");
      const leaseOk = await checkLeaseOrSupersede(admin, user.id, suppliedLease);
      if (!leaseOk) {
        return json(409, {
          error: "Phiên đăng nhập này đã được thay thế bởi cửa sổ hoặc thiết bị mới.",
          code: "SESSION_SUPERSEDED",
        }, cors);
      }
      const slot = path === "/api/save/import-local" ? 1 : Number(url.searchParams.get("slot") ?? 1);
      if (!Number.isInteger(slot) || slot < 1 || slot > 3) {
        return json(400, { error: "Ô nhân vật phải nằm trong khoảng 1–3." }, cors);
      }
      const rawText = await req.text();
      if (new TextEncoder().encode(rawText).byteLength > MAX_SAVE_BYTES + 1024) {
        return json(413, { error: "Save vượt quá giới hạn 64 KB." }, cors);
      }
      let body: { save?: unknown; expectedVersion?: unknown } | null = null;
      try {
        body = JSON.parse(rawText);
      } catch {
        return json(400, { error: "JSON save không hợp lệ." }, cors);
      }
      if (!body?.save || typeof body.save !== "object" || typeof body.expectedVersion !== "number" || !Number.isInteger(body.expectedVersion) || body.expectedVersion < 0) {
        return json(400, { error: "Save hoặc expectedVersion không hợp lệ." }, cors);
      }
      if (new TextEncoder().encode(JSON.stringify(body.save)).byteLength > MAX_SAVE_BYTES) {
        return json(413, { error: "Save vượt quá giới hạn 64 KB." }, cors);
      }
      const idempotencyKey = req.headers.get("idempotency-key") ?? "";
      if (!UUID_RE.test(idempotencyKey)) {
        return json(400, { error: "Idempotency-Key phải là UUID hợp lệ." }, cors);
      }

      const { data: rpcData, error: rpcErr } = await admin.rpc("save_player_save", {
        p_user_id: user.id,
        p_character_slot: slot,
        p_save_json: body.save,
        p_expected_version: body.expectedVersion,
        p_idempotency_key: idempotencyKey,
      });
      if (rpcErr) {
        const msg = rpcErr.message.toLowerCase();
        if (msg.includes("save_conflict")) {
          return json(409, { error: "Save trên cloud đã có phiên bản mới hơn.", code: "SAVE_CONFLICT" }, cors);
        }
        if (msg.includes("save_too_large")) {
          return json(413, { error: "Save vượt quá giới hạn 64 KB." }, cors);
        }
        if (msg.includes("idempotency_key_reused")) {
          return json(409, { error: "Idempotency-Key đã được dùng cho nội dung khác." }, cors);
        }
        return json(500, { error: `Không thể lưu save lên cloud: ${rpcErr.message}` }, cors);
      }
      const status = path === "/api/save/import-local" ? 201 : 200;
      const result = rpcData as { save_json: unknown; version: number; updated_at: string };
      return json(status, { save: result.save_json, version: result.version, updatedAt: result.updated_at }, cors);
    }

    const liveAuthResp = await handleAuthenticatedLiveRoutes({
      req,
      url,
      path,
      admin,
      user,
      username,
      cors,
    });
    if (liveAuthResp) return liveAuthResp;

    // Mailbox read/delete routes (directly backed by Supabase PostgreSQL)
    if (path === "/api/mailbox" && req.method === "GET") {
      const nowIso = new Date().toISOString();
      const { data: rows, error: mailErr } = await admin
        .from("mailbox_messages")
        .select("*")
        .eq("recipient_user_id", user.id)
        .is("deleted_at", null)
        .gt("expires_at", nowIso)
        .order("created_at", { ascending: false })
        .limit(200);
      if (mailErr) return json(503, { error: "Không tải được Hòm Thư." }, cors);
      const { data: logRows } = await admin
        .from("mailbox_claim_logs")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50);

      const messages = (rows ?? []).map((r) => mapMailRow(r as Record<string, unknown>));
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
      return json(200, {
        messages,
        unreadCount: messages.filter((m) => !m.isRead).length,
        unclaimedCount: messages.filter((m) => !m.claimedAt && m.attachments.length > 0).length,
        maxMessages: 200,
        retentionDays: 14,
        history,
      }, cors);
    }

    if (path === "/api/mailbox/history" && req.method === "GET") {
      const { data: logRows } = await admin
        .from("mailbox_claim_logs")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50);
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
      return json(200, { history }, cors);
    }

    const readMatch = /^\/api\/mailbox\/([A-Za-z0-9-]+)\/read$/.exec(path);
    if (req.method === "POST" && readMatch) {
      const mailId = readMatch[1];
      const { data: updated, error: upErr } = await admin
        .from("mailbox_messages")
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq("id", mailId)
        .eq("recipient_user_id", user.id)
        .is("deleted_at", null)
        .select("*")
        .maybeSingle();
      if (upErr || !updated) return json(404, { error: "Không tìm thấy thư." }, cors);
      return json(200, { mail: mapMailRow(updated as Record<string, unknown>) }, cors);
    }

    if (req.method === "POST" && path === "/api/mailbox/delete-read") {
      const { data: deleted } = await admin
        .from("mailbox_messages")
        .update({ deleted_at: new Date().toISOString() })
        .eq("recipient_user_id", user.id)
        .eq("is_read", true)
        .not("claimed_at", "is", null)
        .is("deleted_at", null)
        .select("id");
      return json(200, { deletedCount: deleted?.length ?? 0 }, cors);
    }

    const delMatch = /^\/api\/mailbox\/([A-Za-z0-9-]+)$/.exec(path);
    if (req.method === "DELETE" && delMatch) {
      await admin
        .from("mailbox_messages")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", delMatch[1])
        .eq("recipient_user_id", user.id);
      return json(200, { deleted: true }, cors);
    }

    // Social friends/block & chat report endpoints backed by Supabase tables
    if (path === "/api/social" && (req.method === "GET" || req.method === "POST")) {
      const loadSocial = async () => {
        const { data: rels } = await admin
          .from("player_relationships")
          .select("target_user_id, relation")
          .eq("user_id", user.id);
        const ids = Array.from(new Set((rels ?? []).map((r) => r.target_user_id)));
        const nameById = new Map<string, string>();
        if (ids.length > 0) {
          const { data: profs } = await admin.from("profiles").select("id, username").in("id", ids);
          for (const p of profs ?? []) nameById.set(p.id, p.username);
        }
        const friends: Array<{ userId: string; username: string; online: boolean }> = [];
        const blocked: Array<{ userId: string; username: string }> = [];
        for (const r of rels ?? []) {
          const uname = nameById.get(r.target_user_id) ?? "Player";
          if (r.relation === "friend") friends.push({ userId: r.target_user_id, username: uname, online: false });
          else if (r.relation === "blocked") blocked.push({ userId: r.target_user_id, username: uname });
        }
        return { friends, blocked };
      };
      if (req.method === "GET") {
        return json(200, await loadSocial(), cors);
      }
      const body = (await req.json().catch(() => null)) as { action?: unknown; username?: unknown } | null;
      const action = typeof body?.action === "string" ? body.action : "";
      const targetName = typeof body?.username === "string" ? body.username.trim() : "";
      if (!USERNAME_RE.test(targetName)) {
        return json(400, { error: "Tên người chơi phải dài 3–20 ký tự." }, cors);
      }
      if (!["friend_add", "friend_remove", "block", "unblock"].includes(action)) {
        return json(400, { error: "Thao tác xã hội không hợp lệ." }, cors);
      }
      const { data: targetProf } = await admin
        .from("profiles")
        .select("id")
        .ilike("username", escapeIlike(targetName))
        .limit(1)
        .maybeSingle();
      if (!targetProf?.id || targetProf.id === user.id) {
        return json(targetProf?.id === user.id ? 400 : 404, {
          error: targetProf?.id === user.id ? "Không thể tự thao tác với chính mình." : "Không tìm thấy người chơi này.",
        }, cors);
      }
      const relation = action.startsWith("friend_") ? "friend" : "blocked";
      if (action === "friend_add" || action === "block") {
        await admin.from("player_relationships").upsert({
          user_id: user.id,
          target_user_id: targetProf.id,
          relation,
        }, { onConflict: "user_id,target_user_id,relation" });
      } else {
        await admin
          .from("player_relationships")
          .delete()
          .eq("user_id", user.id)
          .eq("target_user_id", targetProf.id)
          .eq("relation", relation);
      }
      return json(200, await loadSocial(), cors);
    }

    if (path === "/api/chat/history" && req.method === "GET") {
      const serverId = (url.searchParams.get("serverId") ?? "aethel-1").trim() || "aethel-1";
      const mapId = (url.searchParams.get("mapId") ?? "town").trim() || "town";
      const baseServerSummary = GAME_SERVERS.find((s) => s.id === serverId);
      if (!baseServerSummary) {
        return json(404, { error: "Không tìm thấy máy chủ công cộng." }, cors);
      }
      const { counts: liveShardCounts } = await loadLiveShardCounts(admin);
      const serverSummary = {
        ...baseServerSummary,
        onlinePlayers: liveShardCounts.get(baseServerSummary.id) ?? 0,
      };
      if (!MAP_ID_RE.test(mapId)) {
        return json(400, { error: "Mã bản đồ không hợp lệ." }, cors);
      }

      const { data: blockRels } = await admin
        .from("player_relationships")
        .select("user_id, target_user_id")
        .eq("relation", "blocked")
        .or(`user_id.eq.${user.id},target_user_id.eq.${user.id}`);
      const blockedByMe = new Set<string>();
      const blockedEither = new Set<string>();
      for (const rel of blockRels ?? []) {
        if (rel.user_id === user.id) {
          blockedByMe.add(rel.target_user_id);
          blockedEither.add(rel.target_user_id);
        } else if (rel.target_user_id === user.id) {
          blockedEither.add(rel.user_id);
        }
      }

      const [worldRes, areaRes, whisperRes] = await Promise.all([
        admin
          .from("chat_messages")
          .select("*")
          .eq("server_id", serverId)
          .eq("channel", "world")
          .order("created_at", { ascending: false })
          .limit(40),
        admin
          .from("chat_messages")
          .select("*")
          .eq("server_id", serverId)
          .eq("map_id", mapId)
          .eq("channel", "area")
          .order("created_at", { ascending: false })
          .limit(30),
        admin
          .from("chat_messages")
          .select("*")
          .eq("server_id", serverId)
          .eq("channel", "whisper")
          .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);

      if (worldRes.error || areaRes.error || whisperRes.error) {
        return json(503, { error: "Không tải được lịch sử chat lúc này." }, cors);
      }

      const seen = new Set<string>();
      const combined: Record<string, unknown>[] = [];
      for (const row of [...(worldRes.data ?? []), ...(areaRes.data ?? []), ...(whisperRes.data ?? [])]) {
        const id = String(row.id);
        if (seen.has(id)) continue;
        if (blockedEither.has(String(row.sender_id))) continue;
        seen.add(id);
        combined.push(row as Record<string, unknown>);
      }
      combined.sort((a, b) => new Date(String(a.created_at)).getTime() - new Date(String(b.created_at)).getTime());
      const messages = combined.slice(-80).map((row) => mapChatRow(row));
      return json(200, {
        server: serverSummary,
        userId: user.id,
        username,
        messages,
        blockedUserIds: Array.from(blockedByMe),
      }, cors);
    }

    if (path === "/api/chat/send" && req.method === "POST") {
      const suppliedLease = req.headers.get("x-session-lease");
      const leaseOk = await checkLeaseOrSupersede(admin, user.id, suppliedLease);
      if (!leaseOk) {
        return json(409, {
          error: "Phiên đăng nhập này đã được thay thế bởi cửa sổ hoặc thiết bị mới.",
          code: "SESSION_SUPERSEDED",
        }, cors);
      }

      const { data: muteRow } = await admin
        .from("chat_mutes")
        .select("expires_at, reason")
        .eq("user_id", user.id)
        .maybeSingle();
      if (muteRow?.expires_at) {
        const muteUntil = new Date(muteRow.expires_at).getTime();
        if (muteUntil > Date.now()) {
          const remainSec = Math.max(1, Math.ceil((muteUntil - Date.now()) / 1_000));
          return json(403, { error: `Chat của bạn bị tạm khóa thêm ${remainSec} giây: ${muteRow.reason}` }, cors);
        }
      }

      const body = (await req.json().catch(() => null)) as {
        serverId?: unknown;
        mapId?: unknown;
        instanceId?: unknown;
        channel?: unknown;
        text?: unknown;
        recipientName?: unknown;
      } | null;
      const serverId = typeof body?.serverId === "string" ? body.serverId.trim() || "aethel-1" : "aethel-1";
      const mapId = typeof body?.mapId === "string" ? body.mapId.trim() || "town" : "town";
      const instanceId = typeof body?.instanceId === "string" ? body.instanceId.trim().slice(0, 64) || "cloud-1" : "cloud-1";
      if (!GAME_SERVERS.some((s) => s.id === serverId)) {
        return json(404, { error: "Không tìm thấy máy chủ công cộng." }, cors);
      }
      if (!MAP_ID_RE.test(mapId)) {
        return json(400, { error: "Mã bản đồ không hợp lệ." }, cors);
      }

      let channel = typeof body?.channel === "string" ? body.channel.trim() : "";
      if (channel !== "world" && channel !== "area" && channel !== "whisper") {
        return json(400, { error: "Kênh chat không hợp lệ." }, cors);
      }
      let recipientName = typeof body?.recipientName === "string" ? body.recipientName.trim().slice(0, 20) : "";
      let rawText = typeof body?.text === "string" ? body.text : "";

      const whisperCmd = /^\/w\s+([A-Za-z0-9_]{3,20})\s+([\s\S]+)$/i.exec(rawText.trim());
      const replyCmd = /^\/r\s+([\s\S]+)$/i.exec(rawText.trim());
      if (whisperCmd) {
        channel = "whisper";
        recipientName = whisperCmd[1];
        rawText = whisperCmd[2];
      } else if (replyCmd) {
        channel = "whisper";
        rawText = replyCmd[1];
        if (!recipientName) {
          const { data: lastIn } = await admin
            .from("chat_messages")
            .select("sender_name")
            .eq("server_id", serverId)
            .eq("channel", "whisper")
            .eq("recipient_id", user.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          recipientName = lastIn?.sender_name ?? "";
          if (!recipientName) {
            return json(400, { error: "Chưa có tin nhắn thì thầm để trả lời." }, cors);
          }
        }
      }

      const cleanText = sanitizeAndMaskChatText(rawText);
      if (!cleanText) {
        return json(400, { error: "Tin nhắn không được để trống." }, cors);
      }

      const now = Date.now();
      const { data: recentSent } = await admin
        .from("chat_messages")
        .select("channel, created_at")
        .eq("sender_id", user.id)
        .order("created_at", { ascending: false })
        .limit(5);
      if (recentSent && recentSent.length > 0) {
        if (channel === "world") {
          const latestWorld = recentSent.find((r) => r.channel === "world");
          if (latestWorld && now - new Date(latestWorld.created_at).getTime() < 4_800) {
            return new Response(JSON.stringify({ error: "Chat Thế Giới có thời gian chờ 5 giây." }), {
              status: 429,
              headers: { ...cors, "Retry-After": "5", "Content-Type": "application/json; charset=utf-8" },
            });
          }
        }
        const latestMs = new Date(recentSent[0].created_at).getTime();
        if (now - latestMs < 950) {
          return new Response(JSON.stringify({ error: "Bạn đang gửi tin nhắn quá nhanh." }), {
            status: 429,
            headers: { ...cors, "Retry-After": "1", "Content-Type": "application/json; charset=utf-8" },
          });
        }
      }

      let recipientId: string | null = null;
      let resolvedRecipientName: string | null = null;
      if (channel === "whisper") {
        if (!USERNAME_RE.test(recipientName)) {
          return json(400, { error: "Vui lòng nhập tên người chơi nhận thì thầm (3–20 ký tự)." }, cors);
        }
        const { data: targetProf } = await admin
          .from("profiles")
          .select("id, username")
          .ilike("username", escapeIlike(recipientName))
          .limit(1)
          .maybeSingle();
        if (!targetProf?.id) {
          return json(404, { error: `Không tìm thấy người chơi "${recipientName}".` }, cors);
        }
        if (targetProf.id === user.id) {
          return json(400, { error: "Không thể thì thầm với chính mình." }, cors);
        }
        const { data: blockPair } = await admin
          .from("player_relationships")
          .select("user_id")
          .eq("relation", "blocked")
          .or(`and(user_id.eq.${user.id},target_user_id.eq.${targetProf.id}),and(user_id.eq.${targetProf.id},target_user_id.eq.${user.id})`)
          .limit(1)
          .maybeSingle();
        if (blockPair) {
          return json(403, { error: "Không thể thì thầm với người chơi đã bị chặn." }, cors);
        }
        recipientId = targetProf.id;
        resolvedRecipientName = targetProf.username;
      }

      const { data: inserted, error: insertErr } = await admin
        .from("chat_messages")
        .insert({
          server_id: serverId,
          map_id: mapId,
          instance_id: instanceId,
          channel,
          sender_id: user.id,
          sender_name: username,
          recipient_id: recipientId,
          recipient_name: resolvedRecipientName,
          body: cleanText,
        })
        .select("*")
        .single();

      if (insertErr || !inserted) {
        return json(503, { error: "Không thể gửi tin nhắn lúc này." }, cors);
      }

      if (Math.random() < 0.05) {
        const cutoffIso = new Date(now - 7 * 24 * 60 * 60 * 1_000).toISOString();
        void admin.from("chat_messages").delete().lt("created_at", cutoffIso);
      }

      return json(201, { message: mapChatRow(inserted as Record<string, unknown>) }, cors);
    }

    if (path === "/api/chat/report" && req.method === "POST") {
      const body = (await req.json().catch(() => null)) as { username?: unknown; reason?: unknown } | null;
      const targetName = typeof body?.username === "string" ? body.username.trim() : "";
      const reason = typeof body?.reason === "string" ? body.reason.replace(/<[^>]*>/g, "").trim().slice(0, 500) : "";
      if (!USERNAME_RE.test(targetName) || reason.length < 5) {
        return json(400, { error: "Báo cáo cần tên người chơi và lý do dài ít nhất 5 ký tự." }, cors);
      }
      const { data: targetProf } = await admin
        .from("profiles")
        .select("id")
        .ilike("username", escapeIlike(targetName))
        .limit(1)
        .maybeSingle();
      if (!targetProf?.id) {
        return json(404, { error: "Không tìm thấy người chơi bị báo cáo." }, cors);
      }
      await admin.from("chat_reports").insert({
        reporter_id: user.id,
        reported_user_id: targetProf.id,
        reason,
      });
      return json(201, { status: "reported" }, cors);
    }

    return json(404, { error: "Endpoint không tồn tại hoặc yêu cầu Dedicated Game Server." }, cors);
  } catch (err) {
    console.error("pixtel-api error:", err);
    return json(500, { error: "Lỗi nội bộ máy chủ Supabase Edge." }, cors);
  }
});
