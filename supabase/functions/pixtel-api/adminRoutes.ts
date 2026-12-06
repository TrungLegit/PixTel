import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { EDGE_ITEM_CATALOG, EDGE_ITEM_MAP } from "./itemCatalog.ts";

export type StaffRole = "player" | "moderator" | "admin" | "super_admin";

export type AdminPermission =
  | "players:read"
  | "players:mute"
  | "players:ban"
  | "players:ban_permanent"
  | "items:read"
  | "items:write"
  | "rewards:send"
  | "monitoring:read"
  | "audit:read"
  | "roles:manage"
  | "sessions:manage";

const FULL_ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  "players:read",
  "players:mute",
  "players:ban",
  "players:ban_permanent",
  "items:read",
  "items:write",
  "rewards:send",
  "monitoring:read",
  "audit:read",
  "roles:manage",
  "sessions:manage",
];

export const ROLE_PERMISSIONS: Record<StaffRole, readonly AdminPermission[]> = {
  player: [],
  moderator: [
    "players:read",
    "players:mute",
    "players:ban",
    "items:read",
    "monitoring:read",
    "audit:read",
  ],
  admin: FULL_ADMIN_PERMISSIONS,
  super_admin: FULL_ADMIN_PERMISSIONS,
};

const GAME_SHARDS = [
  { id: "aethel-1", name: "Aethel-1 · Khởi Nguyên", capacity: 50 },
  { id: "aethel-2", name: "Aethel-2 · Thạch Anh", capacity: 50 },
  { id: "aethel-3", name: "Aethel-3 · Hổ Phách", capacity: 50 },
  { id: "aethel-4", name: "Aethel-4 · Vô Sắc", capacity: 50 },
  { id: "aethel-5", name: "Aethel-5 · Tinh Vân", capacity: 50 },
] as const;

const EQUIP_SLOTS = [
  "weapon", "offhand", "helm", "armor", "boots", "ring", "neck", "earring",
] as const;

const VALID_MAIL_TYPES = new Set([
  "system", "admin", "reward", "event", "gift_code", "trade_recovery", "checkin",
]);

const DEFAULT_ALLOWED_REDIRECT_ORIGINS = [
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
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ADMIN_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const PRESENCE_TTL_MS = 45_000;

interface AdminActor {
  userId: string | null;
  username: string;
  role: StaffRole;
  ip: string | null;
  providerUserId?: number;
}

interface AdminMeResponse {
  id: string;
  username: string;
  displayName?: string;
  providerUserId?: number;
  providerLogin?: string;
  sessionId?: string;
  authProvider?: "admin_oauth" | "supabase_oauth" | "supabase_role";
  role: StaffRole;
  permissions: readonly AdminPermission[];
}

function isRec(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function jResp(status: number, body: unknown, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
  });
}

function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw ?? "")
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function getClientIp(req: Request): string | null {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf.slice(0, 64);
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd ? fwd.slice(0, 64) : null;
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str: string): Uint8Array {
  const norm = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function signStatelessToken(payload: Record<string, unknown>, secret: string): Promise<string> {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await hmacKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
  return `${body}.${toBase64Url(sig)}`;
}

async function verifyStatelessToken(token: string, secret: string): Promise<Record<string, unknown> | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  try {
    const key = await hmacKey(secret);
    const sigBytes = fromBase64Url(parts[1]);
    const ok = await crypto.subtle.verify("HMAC", key, sigBytes, new TextEncoder().encode(parts[0]));
    if (!ok) return null;
    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
    if (!isRec(decoded)) return null;
    if (typeof decoded.exp === "number" && decoded.exp <= Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

function resolveOAuthConfig() {
  const rawProvider = (Deno.env.get("ADMIN_OAUTH_PROVIDER") ?? "github").trim().toLowerCase();
  const provider: "github" | "gitlab" | "forgejo" =
    rawProvider === "forgejo" ? "forgejo" : rawProvider === "gitlab" ? "gitlab" : "github";
  const defaultBase =
    provider === "forgejo"
      ? "https://codeberg.org"
      : provider === "gitlab"
        ? "https://gitlab.com"
        : "https://github.com";
  const baseUrl = (Deno.env.get("ADMIN_OAUTH_BASE_URL") ?? defaultBase).trim().replace(/\/+$/, "");
  const clientId = (Deno.env.get("ADMIN_OAUTH_CLIENT_ID") ?? "").trim();
  const clientSecret = (Deno.env.get("ADMIN_OAUTH_CLIENT_SECRET") ?? "").trim();
  const callbackUrl = (Deno.env.get("ADMIN_OAUTH_CALLBACK_URL") ?? "").trim();
  const providerLabel =
    provider === "forgejo"
      ? (baseUrl.includes("codeberg.org") ? "Codeberg / Forgejo" : "Forgejo OAuth")
      : provider === "gitlab"
        ? "GitLab OAuth"
        : "GitHub OAuth";
  return {
    provider,
    baseUrl,
    clientId,
    clientSecret,
    callbackUrl,
    providerLabel,
    enabled: Boolean(clientId && clientSecret),
    supabaseOAuthEnabled: Deno.env.get("SUPABASE_OAUTH_ENABLED") === "true",
  };
}

function resolveSafeRedirectUrl(raw: string | null, reqOrigin: string): string {
  const fallback = "https://pixtel.pages.dev/admin";
  if (!raw) return fallback;
  try {
    const parsed = new URL(raw);
    const origin = parsed.origin;
    const isLoopback =
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost");
    if (
      DEFAULT_ALLOWED_REDIRECT_ORIGINS.includes(origin) ||
      PREVIEW_ORIGIN_RE.test(origin) ||
      origin === reqOrigin ||
      isLoopback
    ) {
      return `${parsed.origin}${parsed.pathname}`;
    }
  } catch {
    // Fallback below
  }
  return fallback;
}

function mapPlayerMailToAdminLegacy(r: Record<string, unknown>, nowMs: number) {
  const att = isRec(r.attachments) ? r.attachments : {};
  const goldTotal = Math.max(0, Math.floor(Number(att.gold ?? 0) || 0));
  const items = Array.isArray(att.items) ? att.items.filter(isRec) : [];
  const claimedSet = new Set(
    Array.isArray(r.claimed_attachment_indices) ? r.claimed_attachment_indices.map(Number) : []
  );
  const goldClaimed = Boolean(r.gold_claimed);
  const mappedAtts: Array<Record<string, unknown>> = [];
  if (goldTotal > 0) {
    mappedAtts.push({
      attachmentId: `${String(r.id)}:gold`,
      kind: "currency",
      currency: "gold",
      amount: goldTotal,
      claimed: goldClaimed,
    });
  }
  items.forEach((it, idx) => {
    mappedAtts.push({
      attachmentId: `${String(r.id)}:item:${idx}`,
      kind: "item",
      defId: String(it.defId ?? ""),
      qty: Math.max(1, Number(it.qty ?? 1) || 1),
      ...(typeof it.enhanceLevel === "number" ? { enhanceLevel: it.enhanceLevel } : {}),
      claimed: claimedSet.has(idx),
    });
  });
  const sourceKind = String(r.source_kind ?? "admin");
  const mailType = VALID_MAIL_TYPES.has(sourceKind)
    ? sourceKind
    : sourceKind === "admin_dispatch"
      ? "admin"
      : "reward";
  return {
    id: String(r.id),
    recipientUserId: String(r.user_id ?? ""),
    senderUserId: null,
    senderName: sourceKind.startsWith("admin") ? "GameMaster" : "Hệ Thống PIXTEL",
    mailType,
    subject: String(r.title ?? ""),
    body: String(r.body ?? ""),
    attachments: mappedAtts,
    sourceType: sourceKind,
    sourceRef: (r.source_ref ?? null) as string | null,
    isRead: r.read_at !== null && r.read_at !== undefined,
    readAt: (r.read_at ?? null) as string | null,
    claimedAt: (r.claimed_at ?? null) as string | null,
    expiresAt: String(r.expires_at ?? new Date(nowMs + 30 * MS_PER_DAY).toISOString()),
    createdAt: String(r.created_at ?? new Date(nowMs).toISOString()),
  };
}

function mapLegacyMailRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    recipientUserId: String(r.recipient_user_id),
    senderUserId: (r.sender_user_id ?? null) as string | null,
    senderName: String(r.sender_name ?? "Hệ Thống"),
    mailType: String(r.mail_type ?? "system"),
    subject: String(r.subject ?? ""),
    body: String(r.body ?? ""),
    attachments: Array.isArray(r.attachments) ? r.attachments : [],
    sourceType: String(r.source_type ?? "system"),
    sourceRef: (r.source_ref ?? null) as string | null,
    isRead: Boolean(r.is_read),
    readAt: (r.read_at ?? null) as string | null,
    claimedAt: (r.claimed_at ?? null) as string | null,
    expiresAt: String(r.expires_at ?? ""),
    createdAt: String(r.created_at ?? ""),
  };
}

function mapAuditRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    actorUserId: (r.actor_user_id ?? null) as string | null,
    actorUsername: String(r.actor_username ?? "System"),
    actorRole: String(r.actor_role ?? "system"),
    action: String(r.action ?? ""),
    targetType: String(r.target_type ?? ""),
    targetId: (r.target_id ?? null) as string | null,
    details: isRec(r.details) ? r.details : {},
    ipAddress: (r.ip_address ?? null) as string | null,
    createdAt: String(r.created_at ?? ""),
  };
}

function mapSystemEventRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    severity: String(r.severity ?? "info"),
    category: String(r.category ?? "admin"),
    message: String(r.message ?? ""),
    userId: (r.user_id ?? null) as string | null,
    username: null,
    metadata: isRec(r.metadata) ? r.metadata : {},
    createdAt: String(r.created_at ?? ""),
  };
}

async function recordAudit(
  admin: SupabaseClient,
  actor: AdminActor,
  entry: {
    action: string;
    targetType: string;
    targetId?: string | null;
    details?: Record<string, unknown>;
  }
) {
  await admin.from("admin_audit_logs").insert({
    actor_user_id: actor.userId,
    actor_username: sanitizeText(actor.username, 64) || "Admin",
    actor_role: actor.role,
    action: sanitizeText(entry.action, 80) || "admin_action",
    target_type: sanitizeText(entry.targetType, 48) || "system",
    target_id: entry.targetId ?? null,
    details: {
      ...(entry.details ?? {}),
      ...(actor.providerUserId ? { actorProviderUserId: actor.providerUserId } : {}),
    },
    ip_address: actor.ip,
  });
}

async function recordEvent(
  admin: SupabaseClient,
  entry: {
    severity: "info" | "warn" | "error" | "critical";
    category: "system_error" | "suspicious_activity" | "auth" | "mailbox" | "admin";
    message: string;
    userId?: string | null;
    metadata?: Record<string, unknown>;
  }
) {
  await admin.from("system_events").insert({
    severity: entry.severity,
    category: entry.category,
    message: sanitizeText(entry.message, 500) || "System event",
    user_id: entry.userId ?? null,
    metadata: entry.metadata ?? {},
  });
}

async function issueOAuthSessionRow(
  admin: SupabaseClient,
  params: {
    providerUserId: number;
    providerLogin: string;
    displayName: string;
    deviceLabel: string;
    ipAddress: string | null;
  }
) {
  const randomPart = Array.from(crypto.getRandomValues(new Uint8Array(32)));
  const rawToken = `pxadm_${toBase64Url(new Uint8Array(randomPart))}`;
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_MS).toISOString();
  const deviceLabel = sanitizeText(params.deviceLabel, 140) || "Unknown Browser";

  const { data: sessRow, error } = await admin
    .from("admin_sessions")
    .insert({
      token_hash: tokenHash,
      github_user_id: params.providerUserId,
      github_login: sanitizeText(params.providerLogin, 64),
      display_name: sanitizeText(params.displayName, 64),
      role: "super_admin",
      device_label: deviceLabel,
      ip_address: params.ipAddress,
      expires_at: expiresAt,
    })
    .select("*")
    .single();
  if (error || !sessRow) {
    throw new Error(`Không tạo được phiên quản trị: ${error?.message ?? "unknown"}`);
  }

  await admin
    .from("super_admin_identities")
    .update({ last_login_at: nowIso, updated_at: nowIso })
    .eq("github_user_id", params.providerUserId);

  const session = {
    id: String(sessRow.id),
    providerUserId: Number(sessRow.github_user_id),
    providerLogin: String(sessRow.github_login),
    displayName: String(sessRow.display_name),
    role: "super_admin" as const,
    deviceLabel: String(sessRow.device_label),
    ipAddress: (sessRow.ip_address ?? null) as string | null,
    createdAt: String(sessRow.created_at),
    lastSeenAt: String(sessRow.last_seen_at),
    expiresAt: String(sessRow.expires_at),
    revokedAt: null,
  };
  const cfg = resolveOAuthConfig();
  const me: AdminMeResponse = {
    id: `${cfg.provider}:${params.providerUserId}`,
    username: params.providerLogin,
    displayName: params.displayName,
    providerUserId: params.providerUserId,
    providerLogin: params.providerLogin,
    sessionId: session.id,
    authProvider: "admin_oauth",
    role: "super_admin",
    permissions: ROLE_PERMISSIONS.super_admin,
  };
  return { rawToken, session, admin: me };
}

export async function handlePublicAdminRoutes(ctx: {
  req: Request;
  url: URL;
  path: string;
  admin: SupabaseClient;
  cors: Record<string, string>;
}): Promise<Response | null> {
  const { req, url, path, admin, cors } = ctx;
  const cfg = resolveOAuthConfig();
  const signingSecret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

  if (req.method === "GET" && path === "/api/admin/auth/providers") {
    const { count } = await admin
      .from("super_admin_identities")
      .select("github_user_id", { count: "exact", head: true });
    return jResp(200, {
      adminOAuthEnabled: cfg.enabled,
      oauthProvider: cfg.provider,
      oauthProviderLabel: cfg.providerLabel,
      supabaseOAuthEnabled: cfg.supabaseOAuthEnabled,
      approvedSuperAdminCount: typeof count === "number" && count > 0 ? count : 3,
    }, cors);
  }

  if (req.method === "GET" && path === "/api/admin/auth/oauth/start") {
    if (!cfg.enabled) {
      return jResp(503, {
        error: `${cfg.providerLabel} chưa được cấu hình trên máy chủ (thiếu ADMIN_OAUTH_CLIENT_ID / ADMIN_OAUTH_CLIENT_SECRET).`,
      }, cors);
    }
    const reqOrigin = `${url.protocol}//${url.host}`;
    const redirectTo = resolveSafeRedirectUrl(url.searchParams.get("redirect"), reqOrigin);
    const state = await signStatelessToken(
      { kind: "oauth_state", redirectTo, exp: Date.now() + 10 * 60_000 },
      signingSecret
    );
    const callback =
      cfg.callbackUrl || `${url.origin}/functions/v1/pixtel-api/api/admin/auth/oauth/callback`;
    const authPath = cfg.provider === "forgejo"
      ? "/login/oauth/authorize"
      : cfg.provider === "github"
        ? "/login/oauth/authorize"
        : "/oauth/authorize";
    const authUrl = new URL(`${cfg.baseUrl}${authPath}`);
    authUrl.searchParams.set("client_id", cfg.clientId);
    authUrl.searchParams.set("redirect_uri", callback);
    authUrl.searchParams.set("state", state);
    if (cfg.provider === "github") {
      authUrl.searchParams.set("scope", "read:user");
    } else {
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("scope", "read_user");
    }
    return Response.redirect(authUrl.toString(), 302);
  }

  if (req.method === "GET" && path === "/api/admin/auth/oauth/callback") {
    if (!cfg.enabled) {
      return jResp(503, { error: `${cfg.providerLabel} chưa được cấu hình.` }, cors);
    }
    const code = url.searchParams.get("code") ?? "";
    const state = url.searchParams.get("state") ?? "";
    const oauthErr = url.searchParams.get("error_description") ?? url.searchParams.get("error");
    const parsedState = await verifyStatelessToken(state, signingSecret);
    if (!parsedState || parsedState.kind !== "oauth_state") {
      return jResp(400, { error: "Phiên OAuth state không hợp lệ hoặc đã hết hạn." }, cors);
    }
    const redirectUrl = String(parsedState.redirectTo ?? "https://pixtel.pages.dev/admin");
    if (oauthErr || !code) {
      const hash = new URLSearchParams({
        admin_error: oauthErr ? `${cfg.providerLabel} từ chối: ${oauthErr}` : "Thiếu mã OAuth.",
      }).toString();
      return Response.redirect(`${redirectUrl}#${hash}`, 302);
    }

    const callback =
      cfg.callbackUrl || `${url.origin}/functions/v1/pixtel-api/api/admin/auth/oauth/callback`;
    const tokenPath = cfg.provider === "gitlab" ? "/oauth/token" : "/login/oauth/access_token";
    const tokRes = await fetch(`${cfg.baseUrl}${tokenPath}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        code,
        redirect_uri: callback,
        ...(cfg.provider === "gitlab" ? { grant_type: "authorization_code" } : {}),
      }),
    });
    const tokJson = (await tokRes.json().catch(() => null)) as { access_token?: string } | null;
    const accessToken = tokJson?.access_token;
    if (!tokRes.ok || !accessToken) {
      const hash = new URLSearchParams({ admin_error: "Không đổi được token OAuth2." }).toString();
      return Response.redirect(`${redirectUrl}#${hash}`, 302);
    }

    const userApi =
      cfg.provider === "github"
        ? "https://api.github.com/user"
        : cfg.provider === "forgejo"
          ? `${cfg.baseUrl}/api/v1/user`
          : `${cfg.baseUrl}/api/v4/user`;
    const profRes = await fetch(userApi, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${accessToken}`,
        "User-Agent": "PixTel-Admin-Edge",
      },
    });
    const prof = (await profRes.json().catch(() => null)) as Record<string, unknown> | null;
    const providerId = Number(prof?.id ?? 0);
    const providerLogin = String(prof?.login ?? prof?.username ?? "").trim();
    if (!Number.isSafeInteger(providerId) || providerId <= 0 || !providerLogin) {
      const hash = new URLSearchParams({ admin_error: "Không đọc được thông tin tài khoản OAuth." }).toString();
      return Response.redirect(`${redirectUrl}#${hash}`, 302);
    }

    const { data: identity } = await admin
      .from("super_admin_identities")
      .select("*")
      .eq("github_user_id", providerId)
      .maybeSingle();
    if (!identity) {
      await recordEvent(admin, {
        severity: "warn",
        category: "auth",
        message: `Từ chối đăng nhập Admin OAuth không nằm trong whitelist: ${providerLogin} (#${providerId}).`,
        metadata: { provider: cfg.provider, providerId, providerLogin },
      });
      const hash = new URLSearchParams({
        admin_error: `Tài khoản "${providerLogin}" (#${providerId}) không nằm trong danh sách Super Admin được phê duyệt.`,
      }).toString();
      return Response.redirect(`${redirectUrl}#${hash}`, 302);
    }

    const expected = String(identity.expected_github_login);
    const confirmed = typeof identity.confirmed_github_login === "string" ? identity.confirmed_github_login : null;
    const lowActual = providerLogin.toLowerCase();
    const deviceLabel = req.headers.get("user-agent") ?? "Unknown Browser";
    const ipAddress = getClientIp(req);

    if (lowActual !== expected.toLowerCase() && (!confirmed || lowActual !== confirmed.toLowerCase())) {
      const confirmToken = await signStatelessToken(
        {
          kind: "oauth_confirm",
          providerUserId: providerId,
          expectedLogin: expected,
          actualLogin: providerLogin,
          displayName: String(identity.display_name),
          deviceLabel,
          ipAddress,
          exp: Date.now() + 10 * 60_000,
        },
        signingSecret
      );
      const hash = new URLSearchParams({
        admin_confirm: confirmToken,
        provider_id: String(providerId),
        expected,
        actual: providerLogin,
        name: String(identity.display_name),
      }).toString();
      return Response.redirect(`${redirectUrl}#${hash}`, 302);
    }

    const issued = await issueOAuthSessionRow(admin, {
      providerUserId: providerId,
      providerLogin,
      displayName: String(identity.display_name),
      deviceLabel,
      ipAddress,
    });
    const exchangeCode = await signStatelessToken(
      { kind: "oauth_exchange", issued, exp: Date.now() + 2 * 60_000 },
      signingSecret
    );
    const hash = new URLSearchParams({ admin_code: exchangeCode }).toString();
    return Response.redirect(`${redirectUrl}#${hash}`, 302);
  }

  if (req.method === "POST" && path === "/api/admin/auth/exchange") {
    const body = (await req.json().catch(() => null)) as { code?: unknown } | null;
    const code = typeof body?.code === "string" ? body.code.trim() : "";
    const parsed = code ? await verifyStatelessToken(code, signingSecret) : null;
    if (!parsed || parsed.kind !== "oauth_exchange" || !isRec(parsed.issued)) {
      return jResp(401, { error: "Mã phiên đăng nhập OAuth không hợp lệ hoặc đã hết hạn." }, cors);
    }
    const issued = parsed.issued;
    return jResp(200, {
      token: issued.rawToken,
      session: issued.session,
      admin: issued.admin,
    }, cors);
  }

  if (req.method === "POST" && path === "/api/admin/auth/confirm-username") {
    const body = (await req.json().catch(() => null)) as { confirmToken?: unknown; confirmed?: unknown } | null;
    const confirmToken = typeof body?.confirmToken === "string" ? body.confirmToken.trim() : "";
    const confirmed = body?.confirmed === true;
    const pending = confirmToken ? await verifyStatelessToken(confirmToken, signingSecret) : null;
    if (!pending || pending.kind !== "oauth_confirm") {
      return jResp(400, { error: "Yêu cầu xác nhận tên OAuth đã hết hạn hoặc không hợp lệ." }, cors);
    }
    if (!confirmed) {
      return jResp(403, { error: "Bạn đã hủy liên kết tài khoản OAuth có tên khác biệt." }, cors);
    }
    const providerUserId = Number(pending.providerUserId);
    const actualLogin = String(pending.actualLogin);
    const displayName = String(pending.displayName);
    await admin
      .from("super_admin_identities")
      .update({
        confirmed_github_login: actualLogin,
        confirmed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("github_user_id", providerUserId);
    const issued = await issueOAuthSessionRow(admin, {
      providerUserId,
      providerLogin: actualLogin,
      displayName,
      deviceLabel: String(pending.deviceLabel ?? "Unknown Browser"),
      ipAddress: getClientIp(req) ?? (pending.ipAddress ? String(pending.ipAddress) : null),
    });
    return jResp(200, {
      token: issued.rawToken,
      session: issued.session,
      admin: issued.admin,
    }, cors);
  }

  return null;
}

async function resolveAdminAuthContext(ctx: {
  req: Request;
  admin: SupabaseClient;
  cors: Record<string, string>;
}): Promise<{ ok: true; actor: AdminActor; admin: AdminMeResponse; sessionId?: string } | { ok: false; response: Response }> {
  const { req, admin, cors } = ctx;
  const authHeader = req.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(.+)$/i.exec(authHeader)?.[1]?.trim() ?? "";
  if (!token) {
    return {
      ok: false,
      response: jResp(401, { error: "Phiên đăng nhập quản trị không hợp lệ hoặc đã hết hạn." }, cors),
    };
  }
  const ip = getClientIp(req);
  const cfg = resolveOAuthConfig();

  if (token.startsWith("pxadm_")) {
    const tokenHash = await sha256Hex(token);
    const nowIso = new Date().toISOString();
    const { data: sessRow } = await admin
      .from("admin_sessions")
      .select("*")
      .eq("token_hash", tokenHash)
      .is("revoked_at", null)
      .gt("expires_at", nowIso)
      .maybeSingle();
    if (!sessRow) {
      return {
        ok: false,
        response: jResp(401, { error: "Phiên đăng nhập OAuth quản trị đã hết hạn hoặc bị thu hồi." }, cors),
      };
    }
    const providerUserId = Number(sessRow.github_user_id);
    const { data: identity } = await admin
      .from("super_admin_identities")
      .select("*")
      .eq("github_user_id", providerUserId)
      .maybeSingle();
    if (!identity) {
      return {
        ok: false,
        response: jResp(403, { error: "Super Admin không còn nằm trong danh sách được phê duyệt." }, cors),
      };
    }
    void admin.from("admin_sessions").update({ last_seen_at: nowIso }).eq("id", sessRow.id);
    const providerLogin = String(sessRow.github_login);
    const displayName = String(sessRow.display_name ?? identity.display_name);
    return {
      ok: true,
      sessionId: String(sessRow.id),
      admin: {
        id: `${cfg.provider}:${providerUserId}`,
        username: providerLogin,
        displayName,
        providerUserId,
        providerLogin,
        sessionId: String(sessRow.id),
        authProvider: "admin_oauth",
        role: "super_admin",
        permissions: ROLE_PERMISSIONS.super_admin,
      },
      actor: {
        userId: null,
        username: sanitizeText(`${providerLogin} (${displayName})`, 64),
        role: "super_admin",
        ip,
        providerUserId,
      },
    };
  }

  const { data: userData, error: authErr } = await admin.auth.getUser(token);
  if (authErr || !userData.user) {
    return {
      ok: false,
      response: jResp(401, { error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." }, cors),
    };
  }
  const user = userData.user;
  const { data: banRow } = await admin
    .from("player_bans")
    .select("reason, expires_at, active")
    .eq("user_id", user.id)
    .maybeSingle();
  if (banRow?.active && (!banRow.expires_at || Date.parse(String(banRow.expires_at)) > Date.now())) {
    return {
      ok: false,
      response: jResp(403, { error: `Tài khoản đang bị khóa: ${banRow.reason}` }, cors),
    };
  }

  const [{ data: profileRow }, { data: roleRow }, { data: superRows }] = await Promise.all([
    admin.from("profiles").select("username").eq("id", user.id).maybeSingle(),
    admin.from("user_roles").select("role").eq("user_id", user.id).maybeSingle(),
    admin.from("super_admin_identities").select("*"),
  ]);

  const username = String(
    profileRow?.username ??
      (typeof user.user_metadata?.username === "string" ? user.user_metadata.username : "") ??
      user.email?.split("@")[0] ??
      user.id.slice(0, 8)
  ).trim();

  const superList = superRows ?? [];
  let matchedIdentity: Record<string, unknown> | null = null;
  let authProvider: AdminMeResponse["authProvider"] = "supabase_role";

  if (Array.isArray(user.identities)) {
    for (const ident of user.identities) {
      if (ident.provider !== "github" && ident.provider !== "gitlab") continue;
      const pid = Number(ident.identity_data?.provider_id ?? ident.identity_data?.sub ?? ident.id ?? 0);
      const found = superList.find((row) => Number(row.github_user_id) === pid);
      if (found) {
        matchedIdentity = found as Record<string, unknown>;
        authProvider = "supabase_oauth";
        break;
      }
    }
  }

  const dbRoleRaw = String(roleRow?.role ?? "player");
  const effectiveRole: StaffRole =
    matchedIdentity || dbRoleRaw === "super_admin"
      ? "super_admin"
      : dbRoleRaw === "admin"
        ? "admin"
        : dbRoleRaw === "moderator"
          ? "moderator"
          : "player";

  if (effectiveRole === "player") {
    await recordEvent(admin, {
      severity: "warn",
      category: "auth",
      message: `Từ chối truy cập Admin Dashboard từ tài khoản thường: ${username}.`,
      userId: user.id,
      metadata: { username },
    });
    return {
      ok: false,
      response: jResp(403, {
        error: `Tài khoản "${username}" chưa được cấp quyền Quản trị (Moderator / Admin / Super Admin).`,
      }, cors),
    };
  }

  if (!matchedIdentity && effectiveRole === "super_admin") {
    const lowName = username.toLowerCase();
    matchedIdentity =
      (superList.find((row) => {
        const exp = String(row.expected_github_login ?? "").toLowerCase();
        const conf = String(row.confirmed_github_login ?? "").toLowerCase();
        return exp === lowName || conf === lowName || (lowName === "chu0n6" && exp === "chu0n6-iot");
      }) as Record<string, unknown> | undefined) ?? null;
  }

  const displayName = matchedIdentity ? String(matchedIdentity.display_name) : undefined;
  const providerUserId = matchedIdentity ? Number(matchedIdentity.github_user_id) : undefined;
  const providerLogin = matchedIdentity
    ? String(matchedIdentity.confirmed_github_login ?? matchedIdentity.expected_github_login)
    : undefined;

  return {
    ok: true,
    admin: {
      id: user.id,
      username,
      ...(displayName ? { displayName } : {}),
      ...(providerUserId ? { providerUserId } : {}),
      ...(providerLogin ? { providerLogin } : {}),
      authProvider,
      role: effectiveRole,
      permissions: ROLE_PERMISSIONS[effectiveRole],
    },
    actor: {
      userId: user.id,
      username: sanitizeText(username, 64),
      role: effectiveRole,
      ip,
      ...(providerUserId ? { providerUserId } : {}),
    },
  };
}

function hasPerm(role: StaffRole, perm: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role].includes(perm);
}

export async function handleAdminRoutes(ctx: {
  req: Request;
  url: URL;
  path: string;
  admin: SupabaseClient;
  cors: Record<string, string>;
}): Promise<Response | null> {
  const { req, url, path, admin, cors } = ctx;
  if (!path.startsWith("/api/admin")) return null;

  const auth = await resolveAdminAuthContext({ req, admin, cors });
  if (!auth.ok) return auth.response;

  const { actor, admin: me, sessionId } = auth;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const denyIfMissing = async (perm: AdminPermission): Promise<Response | null> => {
    if (hasPerm(actor.role, perm)) return null;
    await recordEvent(admin, {
      severity: "warn",
      category: "auth",
      message: `Từ chối truy cập (${perm}) cho ${actor.username} (role=${actor.role}).`,
      userId: actor.userId,
      metadata: { perm, role: actor.role },
    });
    return jResp(403, { error: "Bạn không có quyền thực hiện thao tác quản trị này." }, cors);
  };

  if (req.method === "GET" && path === "/api/admin/me") {
    return jResp(200, me, cors);
  }

  if (req.method === "POST" && path === "/api/admin/auth/logout") {
    let revoked = false;
    if (sessionId) {
      const { data: rev } = await admin
        .from("admin_sessions")
        .update({ revoked_at: nowIso })
        .eq("id", sessionId)
        .is("revoked_at", null)
        .select("id")
        .maybeSingle();
      revoked = Boolean(rev?.id);
      await recordAudit(admin, actor, {
        action: "admin_logout",
        targetType: "admin_session",
        targetId: sessionId,
        details: { revoked },
      });
    }
    return jResp(200, { loggedOut: true, revoked }, cors);
  }

  if (req.method === "GET" && path === "/api/admin/sessions") {
    const denied = await denyIfMissing("sessions:manage");
    if (denied) return denied;
    const [{ data: saRows }, { data: sessRows }] = await Promise.all([
      admin.from("super_admin_identities").select("*").order("created_at", { ascending: true }),
      admin
        .from("admin_sessions")
        .select("*")
        .is("revoked_at", null)
        .gt("expires_at", nowIso)
        .order("last_seen_at", { ascending: false })
        .limit(100),
    ]);
    return jResp(200, {
      approvedSuperAdmins: (saRows ?? []).map((sa) => ({
        name: String(sa.display_name),
        providerLogin: String(sa.confirmed_github_login ?? sa.expected_github_login),
        providerUserId: Number(sa.github_user_id),
        role: "super_admin" as const,
      })),
      sessions: (sessRows ?? []).map((s) => ({
        id: String(s.id),
        providerUserId: Number(s.github_user_id),
        providerLogin: String(s.github_login),
        displayName: String(s.display_name),
        role: "super_admin" as const,
        deviceLabel: String(s.device_label ?? "Unknown Browser"),
        ipAddress: (s.ip_address ?? null) as string | null,
        createdAt: String(s.created_at),
        lastSeenAt: String(s.last_seen_at),
        expiresAt: String(s.expires_at),
        revokedAt: (s.revoked_at ?? null) as string | null,
        current: sessionId ? String(s.id) === sessionId : false,
      })),
    }, cors);
  }

  const sessDeleteMatch = /^\/api\/admin\/sessions\/([^/]+)$/.exec(path);
  if (req.method === "DELETE" && sessDeleteMatch) {
    const denied = await denyIfMissing("sessions:manage");
    if (denied) return denied;
    const targetSessionId = decodeURIComponent(sessDeleteMatch[1]);
    const { data: rev } = await admin
      .from("admin_sessions")
      .update({ revoked_at: nowIso })
      .eq("id", targetSessionId)
      .is("revoked_at", null)
      .select("id")
      .maybeSingle();
    const revoked = Boolean(rev?.id);
    await recordAudit(admin, actor, {
      action: "admin_session_revoke",
      targetType: "admin_session",
      targetId: targetSessionId,
      details: { revoked },
    });
    return jResp(200, { revoked, sessionId: targetSessionId }, cors);
  }

  if (req.method === "GET" && path === "/api/admin/overview") {
    const denied = await denyIfMissing("monitoring:read");
    if (denied) return denied;
    const pingStart = Date.now();
    const [
      { count: totalPlayers, error: pingErr },
      { count: activeBans },
      { count: openReports },
      { data: activePresenceRows, error: presenceErr },
      { data: p7Mails },
      { data: legacyMails },
      { data: auditRows },
      { data: sysEvents },
    ] = await Promise.all([
      admin.from("profiles").select("id", { count: "exact", head: true }),
      admin.from("player_bans").select("user_id", { count: "exact", head: true }).eq("active", true),
      admin.from("chat_reports").select("id", { count: "exact", head: true }).eq("status", "open"),
      admin
        .from("player_online_presence")
        .select("user_id, server_id, map_id, coop_room_code, last_seen_at")
        .gt("last_seen_at", new Date(nowMs - PRESENCE_TTL_MS).toISOString()),
      admin.from("player_mailbox").select("created_at, claimed_at").order("created_at", { ascending: false }).limit(200),
      admin.from("mailbox_messages").select("created_at, claimed_at").order("created_at", { ascending: false }).limit(200),
      admin.from("admin_audit_logs").select("*").order("created_at", { ascending: false }).limit(25),
      admin.from("system_events").select("*").order("created_at", { ascending: false }).limit(80),
    ]);
    const dbLatencyMs = Math.max(1, Date.now() - pingStart);
    const dayAgo = nowMs - MS_PER_DAY;
    const allMails = [...(p7Mails ?? []), ...(legacyMails ?? [])];
    const mailsDelivered24h = allMails.filter((m) => Date.parse(String(m.created_at)) >= dayAgo).length;
    const mailsClaimed24h = allMails.filter((m) => m.claimed_at && Date.parse(String(m.claimed_at)) >= dayAgo).length;

    const events = (sysEvents ?? []).map((e) => mapSystemEventRow(e as Record<string, unknown>));
    const recentErrors = events.filter(
      (e) => e.category === "system_error" || e.severity === "error" || e.severity === "critical"
    ).slice(0, 20);
    const suspiciousAlerts = events.filter((e) => e.category === "suspicious_activity").slice(0, 20);
    const systemErrors24h = events.filter(
      (e) => (e.category === "system_error" || e.severity === "error" || e.severity === "critical") && Date.parse(e.createdAt) >= dayAgo
    ).length;
    const suspiciousEvents24h = events.filter(
      (e) => e.category === "suspicious_activity" && Date.parse(e.createdAt) >= dayAgo
    ).length;

    const denoMem = typeof (Deno as { memoryUsage?: () => { rss: number; heapUsed: number; heapTotal: number } }).memoryUsage === "function"
      ? (Deno as { memoryUsage: () => { rss: number; heapUsed: number; heapTotal: number } }).memoryUsage()
      : { rss: 0, heapUsed: 0, heapTotal: 0 };

    const livePresence = presenceErr ? [] : (activePresenceRows ?? []);
    const shardOnlineCounts = new Map<string, number>(GAME_SHARDS.map((s) => [s.id, 0]));
    const activeRooms = new Set<string>();
    const activeUserIds = new Set<string>();
    for (const row of livePresence) {
      const uid = typeof row.user_id === "string" ? row.user_id : "";
      if (uid) activeUserIds.add(uid);
      const sid = typeof row.server_id === "string" ? row.server_id.trim() : "";
      if (sid && shardOnlineCounts.has(sid)) {
        shardOnlineCounts.set(sid, (shardOnlineCounts.get(sid) ?? 0) + 1);
      }
      const room = typeof row.coop_room_code === "string" ? row.coop_room_code.trim() : "";
      if (room) activeRooms.add(room);
    }
    const activeCount = activeUserIds.size;

    return jResp(200, {
      timestamp: nowIso,
      kpis: {
        totalPlayers: totalPlayers ?? 0,
        onlinePlayers: activeCount,
        activeCoopRooms: activeRooms.size,
        activeBans: activeBans ?? 0,
        openReports: openReports ?? 0,
        mailsDelivered24h,
        mailsClaimed24h,
        systemErrors24h,
        suspiciousEvents24h,
      },
      serviceHealth: {
        status: pingErr ? "degraded" : "ok",
        version: "pixtel-api-v9",
        uptimeSec: Math.max(1, Math.floor(performance.now() / 1000)),
        databaseStatus: pingErr ? "degraded" : "ok",
        databaseLatencyMs: dbLatencyMs,
        memoryRssMb: Math.round((denoMem.rss / 1024 / 1024) * 10) / 10,
        memoryHeapUsedMb: Math.round((denoMem.heapUsed / 1024 / 1024) * 10) / 10,
        memoryHeapTotalMb: Math.round((denoMem.heapTotal / 1024 / 1024) * 10) / 10,
        wsConnections: activeCount,
      },
      shards: GAME_SHARDS.map((s) => ({
        id: s.id,
        name: s.name,
        onlinePlayers: shardOnlineCounts.get(s.id) ?? 0,
        capacity: s.capacity,
        status: "available",
      })),
      recentActivity: (auditRows ?? []).map((a) => mapAuditRow(a as Record<string, unknown>)).slice(0, 15),
      recentErrors,
      suspiciousAlerts,
    }, cors);
  }

  async function buildAllPlayerSummaries(query?: string) {
    const [{ data: profiles }, { data: saves }, { data: roles }, { data: bans }, { data: mutes }, presenceRes] =
      await Promise.all([
        admin.from("profiles").select("id, username, created_at").order("created_at", { ascending: false }).limit(500),
        admin.from("player_saves").select("user_id, save_json, version, updated_at").eq("character_slot", 1).limit(500),
        admin.from("user_roles").select("user_id, role"),
        admin.from("player_bans").select("user_id, reason, expires_at, active"),
        admin.from("chat_mutes").select("user_id, expires_at"),
        admin
          .from("player_online_presence")
          .select("user_id, server_id, map_id, coop_room_code, last_seen_at")
          .gt("last_seen_at", new Date(nowMs - PRESENCE_TTL_MS).toISOString()),
      ]);

    const saveMap = new Map((saves ?? []).map((s) => [String(s.user_id), s as Record<string, unknown>]));
    const roleMap = new Map((roles ?? []).map((r) => [String(r.user_id), String(r.role) as StaffRole]));
    const banMap = new Map((bans ?? []).map((b) => [String(b.user_id), b as Record<string, unknown>]));
    const muteMap = new Map((mutes ?? []).map((m) => [String(m.user_id), Date.parse(String(m.expires_at))]));
    const presenceRows = presenceRes.error ? [] : (presenceRes.data ?? []);
    const presenceMap = new Map(
      presenceRows.map((row) => [String(row.user_id), row as Record<string, unknown>]),
    );

    const qLower = (query ?? "").trim().toLowerCase();
    return (profiles ?? [])
      .map((p) => {
        const uid = String(p.id);
        const username = String(p.username ?? "Player");
        const saveRow = saveMap.get(uid);
        const sv = saveRow && isRec(saveRow.save_json) ? saveRow.save_json : null;
        const pl = sv && isRec(sv.player) ? sv.player : {};
        const bag = sv && Array.isArray(sv.bag) ? sv.bag : [];
        const ban = banMap.get(uid);
        const banActive = Boolean(
          ban?.active && (!ban.expires_at || Date.parse(String(ban.expires_at)) > nowMs)
        );
        const pres = presenceMap.get(uid);
        const presTs = pres?.last_seen_at ? Date.parse(String(pres.last_seen_at)) : 0;
        const isOnline = presTs > nowMs - PRESENCE_TTL_MS;
        const muteExp = muteMap.get(uid) ?? 0;
        return {
          userId: uid,
          username,
          role: roleMap.get(uid) ?? ("player" as StaffRole),
          createdAt: String(p.created_at ?? nowIso),
          online: isOnline,
          serverId: isOnline && typeof pres?.server_id === "string" && pres.server_id ? pres.server_id : null,
          mapId:
            isOnline && typeof pres?.map_id === "string" && pres.map_id
              ? pres.map_id
              : sv && typeof sv.mapId === "string"
                ? sv.mapId
                : null,
          classId: sv && typeof sv.classId === "string" ? sv.classId : null,
          level: Math.max(1, Math.floor(Number(pl.level ?? 1) || 1)),
          gold: Math.max(0, Math.floor(Number(pl.gold ?? 0) || 0)),
          bagCount: bag.length,
          bagCapacity: Math.max(40, Math.floor(Number(sv?.bagCapacity ?? 40) || 40)),
          saveVersion: Number(saveRow?.version ?? 0),
          lastSavedAt: (saveRow?.updated_at ?? null) as string | null,
          banned: banActive,
          banReason: banActive ? String(ban?.reason ?? "") : null,
          banExpiresAt: banActive ? ((ban?.expires_at ?? null) as string | null) : null,
          mutedUntil: muteExp > nowMs ? muteExp : 0,
          _rawSave: sv,
          _rawBan: banActive ? ban : null,
        };
      })
      .filter((row) => !qLower || row.username.toLowerCase().includes(qLower) || row.userId.toLowerCase().includes(qLower));
  }

  if (req.method === "GET" && path === "/api/admin/players") {
    const denied = await denyIfMissing("players:read");
    if (denied) return denied;
    const q = url.searchParams.get("q") ?? undefined;
    const status = url.searchParams.get("status") ?? "all";
    const limitRaw = Number(url.searchParams.get("limit") ?? 50);
    const offsetRaw = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, Math.floor(limitRaw))) : 50;
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, Math.floor(offsetRaw)) : 0;

    let list = await buildAllPlayerSummaries(q);
    if (status === "online") list = list.filter((p) => p.online);
    else if (status === "offline") list = list.filter((p) => !p.online);
    else if (status === "banned") list = list.filter((p) => p.banned);

    const total = list.length;
    const players = list.slice(offset, offset + limit).map(({ _rawSave: _s, _rawBan: _b, ...summary }) => summary);
    return jResp(200, { players, total }, cors);
  }

  const banMatch = /^\/api\/admin\/players\/([^/]+)\/ban$/.exec(path);
  if (req.method === "POST" && banMatch) {
    const denied = await denyIfMissing("players:ban");
    if (denied) return denied;
    const targetUserId = decodeURIComponent(banMatch[1]);
    if (actor.userId && targetUserId === actor.userId) {
      return jResp(400, { error: "Không thể tự khóa tài khoản của chính mình." }, cors);
    }
    const body = (await req.json().catch(() => null)) as { reason?: unknown; durationHours?: unknown } | null;
    const cleanReason = sanitizeText(body?.reason, 500);
    if (cleanReason.length < 3) {
      return jResp(400, { error: "Lý do khóa tài khoản phải dài ít nhất 3 ký tự." }, cors);
    }
    const durationHours = typeof body?.durationHours === "number" ? body.durationHours : null;
    const isPermanent = durationHours === null;
    if (isPermanent && !hasPerm(actor.role, "players:ban_permanent")) {
      return jResp(403, { error: "Chỉ Admin mới có quyền khóa vĩnh viễn." }, cors);
    }
    if (!isPermanent && (!Number.isFinite(durationHours) || durationHours < 1)) {
      return jResp(400, { error: "Thời hạn khóa phải >= 1 giờ." }, cors);
    }
    const { data: targetRoleRow } = await admin.from("user_roles").select("role").eq("user_id", targetUserId).maybeSingle();
    const targetRole = String(targetRoleRow?.role ?? "player");
    if (targetRole === "super_admin") {
      return jResp(403, { error: "Không thể khóa tài khoản Super Admin." }, cors);
    }
    if (targetRole === "admin" && actor.role !== "admin" && actor.role !== "super_admin") {
      return jResp(403, { error: "Không thể khóa tài khoản có quyền cao hơn." }, cors);
    }
    const expiresAt = isPermanent ? null : new Date(nowMs + durationHours * 3600_000).toISOString();
    const { data: banRow, error } = await admin
      .from("player_bans")
      .upsert({
        user_id: targetUserId,
        banned_by: actor.userId,
        reason: cleanReason,
        expires_at: expiresAt,
        active: true,
        updated_at: nowIso,
      }, { onConflict: "user_id" })
      .select("*")
      .single();
    if (error || !banRow) return jResp(500, { error: error?.message ?? "Lỗi khóa tài khoản." }, cors);
    await recordAudit(admin, actor, {
      action: isPermanent ? "ban_player_permanent" : "ban_player_temporary",
      targetType: "player",
      targetId: targetUserId,
      details: { reason: cleanReason, durationHours, expiresAt },
    });
    return jResp(200, {
      ban: {
        userId: String(banRow.user_id),
        bannedBy: (banRow.banned_by ?? null) as string | null,
        reason: String(banRow.reason),
        expiresAt: (banRow.expires_at ?? null) as string | null,
        active: Boolean(banRow.active),
        createdAt: String(banRow.created_at),
        updatedAt: String(banRow.updated_at),
      },
      kickedSessions: 0,
    }, cors);
  }

  const unbanMatch = /^\/api\/admin\/players\/([^/]+)\/unban$/.exec(path);
  if (req.method === "POST" && unbanMatch) {
    const denied = await denyIfMissing("players:ban");
    if (denied) return denied;
    const targetUserId = decodeURIComponent(unbanMatch[1]);
    await admin.from("player_bans").update({ active: false, updated_at: nowIso }).eq("user_id", targetUserId);
    await recordAudit(admin, actor, {
      action: "unban_player",
      targetType: "player",
      targetId: targetUserId,
    });
    return jResp(200, { unbanned: true, userId: targetUserId }, cors);
  }

  const muteMatch = /^\/api\/admin\/players\/([^/]+)\/mute$/.exec(path);
  if (req.method === "POST" && muteMatch) {
    const denied = await denyIfMissing("players:mute");
    if (denied) return denied;
    const targetUserId = decodeURIComponent(muteMatch[1]);
    const body = (await req.json().catch(() => null)) as { durationSeconds?: unknown; reason?: unknown } | null;
    const durationSeconds = Number(body?.durationSeconds ?? 0);
    const cleanReason = sanitizeText(body?.reason, 240);
    if (!Number.isInteger(durationSeconds) || durationSeconds < 30 || durationSeconds > 7 * 86400 || !cleanReason) {
      return jResp(400, { error: "Thời hạn mute (30 giây–7 ngày) hoặc lý do không hợp lệ." }, cors);
    }
    const { data: targetProf } = await admin.from("profiles").select("username").eq("id", targetUserId).maybeSingle();
    if (!targetProf) return jResp(404, { error: "Không tìm thấy người chơi." }, cors);
    const expiresAtMs = nowMs + durationSeconds * 1000;
    await admin.from("chat_mutes").upsert({
      user_id: targetUserId,
      expires_at: new Date(expiresAtMs).toISOString(),
      reason: cleanReason,
      updated_at: nowIso,
    }, { onConflict: "user_id" });
    await recordAudit(admin, actor, {
      action: "mute_player",
      targetType: "player",
      targetId: targetUserId,
      details: { username: targetProf.username, durationSeconds, reason: cleanReason },
    });
    return jResp(200, { userId: targetUserId, username: targetProf.username, expiresAt: expiresAtMs, reason: cleanReason }, cors);
  }

  const roleMatch = /^\/api\/admin\/players\/([^/]+)\/role$/.exec(path);
  if (req.method === "POST" && roleMatch) {
    const denied = await denyIfMissing("roles:manage");
    if (denied) return denied;
    const targetUserId = decodeURIComponent(roleMatch[1]);
    const body = (await req.json().catch(() => null)) as { role?: unknown } | null;
    const nextRole = typeof body?.role === "string" ? body.role : "";
    if (nextRole === "super_admin") {
      return jResp(400, { error: "Quyền super_admin chỉ được cấp qua danh sách whitelist OAuth User ID." }, cors);
    }
    if (nextRole !== "player" && nextRole !== "moderator" && nextRole !== "admin") {
      return jResp(400, { error: "Vai trò không hợp lệ." }, cors);
    }
    if (actor.userId && targetUserId === actor.userId && nextRole !== "admin" && actor.role !== "super_admin") {
      return jResp(400, { error: "Không thể tự hạ quyền của chính mình." }, cors);
    }
    const { data: prevRow } = await admin.from("user_roles").select("role").eq("user_id", targetUserId).maybeSingle();
    if (prevRow?.role === "super_admin") {
      return jResp(403, { error: "Không thể thay đổi vai trò của tài khoản Super Admin." }, cors);
    }
    await admin.from("user_roles").upsert({
      user_id: targetUserId,
      role: nextRole,
      granted_by: actor.userId,
      updated_at: nowIso,
    }, { onConflict: "user_id" });
    await recordAudit(admin, actor, {
      action: "change_role",
      targetType: "player",
      targetId: targetUserId,
      details: { previousRole: prevRow?.role ?? "player", nextRole },
    });
    return jResp(200, { userId: targetUserId, role: nextRole }, cors);
  }

  const playerDetailMatch = /^\/api\/admin\/players\/([^/]+)$/.exec(path);
  if (req.method === "GET" && playerDetailMatch) {
    const denied = await denyIfMissing("players:read");
    if (denied) return denied;
    const targetUserId = decodeURIComponent(playerDetailMatch[1]);
    const all = await buildAllPlayerSummaries();
    const row = all.find((p) => p.userId === targetUserId);
    if (!row) return jResp(404, { error: "Không tìm thấy người chơi." }, cors);

    const [{ data: p7Mails }, { data: legacyMails }, { data: itemLogs }] = await Promise.all([
      admin.from("player_mailbox").select("*").eq("user_id", targetUserId).order("created_at", { ascending: false }).limit(20),
      admin.from("mailbox_messages").select("*").eq("recipient_user_id", targetUserId).is("deleted_at", null).order("created_at", { ascending: false }).limit(20),
      admin.from("item_audit_logs").select("*").eq("target_user_id", targetUserId).order("created_at", { ascending: false }).limit(40),
    ]);
    const recentMails = [
      ...(p7Mails ?? []).map((m) => mapPlayerMailToAdminLegacy(m as Record<string, unknown>, nowMs)),
      ...(legacyMails ?? []).map((m) => mapLegacyMailRow(m as Record<string, unknown>)),
    ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 30);

    const itemHistory = (itemLogs ?? []).map((h) => ({
      id: String(h.id),
      targetUserId: String(h.target_user_id),
      actorUserId: (h.actor_user_id ?? null) as string | null,
      action: String(h.action),
      itemId: (h.item_id ?? null) as string | null,
      qtyDelta: Number(h.qty_delta ?? 0),
      goldDelta: Number(h.gold_delta ?? 0),
      source: String(h.source ?? ""),
      metadata: isRec(h.metadata) ? h.metadata : {},
      createdAt: String(h.created_at),
    }));

    const { _rawSave, _rawBan, ...summary } = row;
    return jResp(200, {
      ...summary,
      save: _rawSave,
      ban: _rawBan
        ? {
            userId: targetUserId,
            bannedBy: (_rawBan.banned_by ?? null) as string | null,
            reason: String(_rawBan.reason ?? ""),
            expiresAt: (_rawBan.expires_at ?? null) as string | null,
            active: Boolean(_rawBan.active),
            createdAt: String(_rawBan.created_at ?? nowIso),
            updatedAt: String(_rawBan.updated_at ?? nowIso),
          }
        : null,
      recentMails,
      itemHistory,
    }, cors);
  }

  async function buildAdminItemsList(params: { query?: string; category?: string; rarity?: string }) {
    const [{ data: overrides }, { data: saves }] = await Promise.all([
      admin.from("item_catalog_overrides").select("*").limit(500),
      admin.from("player_saves").select("user_id, save_json").eq("character_slot", 1).limit(500),
    ]);
    const overrideMap = new Map((overrides ?? []).map((o) => [String(o.item_id), o as Record<string, unknown>]));
    const holderSets = new Map<string, Set<string>>();
    const qtyCounts = new Map<string, number>();
    const addCount = (itemId: string, userId: string, qty: number) => {
      let set = holderSets.get(itemId);
      if (!set) {
        set = new Set();
        holderSets.set(itemId, set);
      }
      set.add(userId);
      qtyCounts.set(itemId, (qtyCounts.get(itemId) ?? 0) + qty);
    };
    for (const row of saves ?? []) {
      const uid = String(row.user_id);
      const sv = isRec(row.save_json) ? row.save_json : null;
      if (!sv) continue;
      if (isRec(sv.equipment)) {
        for (const slot of EQUIP_SLOTS) {
          const eq = sv.equipment[slot];
          if (isRec(eq) && eq.defId) addCount(String(eq.defId), uid, 1);
        }
      }
      if (Array.isArray(sv.bag)) {
        for (const b of sv.bag) {
          if (isRec(b) && b.defId) addCount(String(b.defId), uid, Math.max(1, Number(b.qty ?? 1) || 1));
        }
      }
      if (Array.isArray(sv.stash)) {
        for (const s of sv.stash) {
          if (isRec(s) && s.defId) addCount(String(s.defId), uid, Math.max(1, Number(s.qty ?? 1) || 1));
        }
      }
    }

    const q = (params.query ?? "").trim().toLowerCase();
    const out = [];
    for (const def of EDGE_ITEM_CATALOG) {
      if (params.category && params.category !== "all" && def.category !== params.category) continue;
      if (params.rarity && params.rarity !== "all" && def.rarity !== params.rarity) continue;
      if (q && !def.id.toLowerCase().includes(q) && !def.name.toLowerCase().includes(q)) continue;
      const ov = overrideMap.get(def.id);
      out.push({
        id: def.id,
        name: def.name,
        category: def.category,
        rarity: def.rarity,
        slot: def.slot,
        requiredClass: def.requiredClass,
        sellPrice: typeof ov?.sell_price === "number" ? ov.sell_price : def.sellPrice,
        buyPrice: ov && ov.buy_price !== undefined ? (ov.buy_price as number | null) : def.buyPrice,
        dropOnly: def.dropOnly,
        isHidden: def.isHidden,
        enabled: typeof ov?.enabled === "boolean" ? ov.enabled : true,
        tradable: typeof ov?.tradable === "boolean" ? ov.tradable : !def.isHidden,
        notes: typeof ov?.notes === "string" ? ov.notes : "",
        totalHolders: holderSets.get(def.id)?.size ?? 0,
        totalQuantity: qtyCounts.get(def.id) ?? 0,
      });
    }
    return out;
  }

  if (req.method === "GET" && path === "/api/admin/items") {
    const denied = await denyIfMissing("items:read");
    if (denied) return denied;
    const items = await buildAdminItemsList({
      query: url.searchParams.get("q") ?? undefined,
      category: url.searchParams.get("category") ?? undefined,
      rarity: url.searchParams.get("rarity") ?? undefined,
    });
    return jResp(200, { items, total: items.length }, cors);
  }

  const holdersMatch = /^\/api\/admin\/items\/([^/]+)\/holders$/.exec(path);
  if (req.method === "GET" && holdersMatch) {
    const denied = await denyIfMissing("items:read");
    if (denied) return denied;
    const itemId = decodeURIComponent(holdersMatch[1]);
    if (!EDGE_ITEM_MAP.has(itemId)) {
      return jResp(404, { error: "Không tìm thấy vật phẩm trong catalog." }, cors);
    }
    const [catalog, players, { data: histRows }] = await Promise.all([
      buildAdminItemsList({ query: itemId }),
      buildAllPlayerSummaries(),
      admin.from("item_audit_logs").select("*").eq("item_id", itemId).order("created_at", { ascending: false }).limit(50),
    ]);
    const item = catalog.find((c) => c.id === itemId)!;
    const holders: Array<Record<string, unknown>> = [];
    for (const p of players) {
      const sv = p._rawSave;
      if (!sv) continue;
      if (isRec(sv.equipment)) {
        for (const slot of EQUIP_SLOTS) {
          const eq = sv.equipment[slot];
          if (isRec(eq) && eq.defId === itemId) {
            holders.push({
              userId: p.userId,
              username: p.username,
              online: p.online,
              location: "equipped",
              qty: 1,
              enhanceLevel: Number(eq.enhanceLevel ?? 0),
              ...(typeof eq.infusedElement === "string" ? { infusedElement: eq.infusedElement } : {}),
            });
          }
        }
      }
      if (Array.isArray(sv.bag)) {
        for (const b of sv.bag) {
          if (isRec(b) && b.defId === itemId) {
            holders.push({
              userId: p.userId,
              username: p.username,
              online: p.online,
              location: "bag",
              qty: Math.max(1, Number(b.qty ?? 1) || 1),
              enhanceLevel: Number(b.enhanceLevel ?? 0),
              ...(typeof b.infusedElement === "string" ? { infusedElement: b.infusedElement } : {}),
            });
          }
        }
      }
      if (Array.isArray(sv.stash)) {
        for (const s of sv.stash) {
          if (isRec(s) && s.defId === itemId) {
            holders.push({
              userId: p.userId,
              username: p.username,
              online: p.online,
              location: "stash",
              qty: Math.max(1, Number(s.qty ?? 1) || 1),
              enhanceLevel: Number(s.enhanceLevel ?? 0),
              ...(typeof s.infusedElement === "string" ? { infusedElement: s.infusedElement } : {}),
            });
          }
        }
      }
    }
    const history = (histRows ?? []).map((h) => ({
      id: String(h.id),
      targetUserId: String(h.target_user_id),
      actorUserId: (h.actor_user_id ?? null) as string | null,
      action: String(h.action),
      itemId: (h.item_id ?? null) as string | null,
      qtyDelta: Number(h.qty_delta ?? 0),
      goldDelta: Number(h.gold_delta ?? 0),
      source: String(h.source ?? ""),
      metadata: isRec(h.metadata) ? h.metadata : {},
      createdAt: String(h.created_at),
    }));
    return jResp(200, { item, holders, history }, cors);
  }

  const itemPatchMatch = /^\/api\/admin\/items\/([^/]+)$/.exec(path);
  if (req.method === "PATCH" && itemPatchMatch) {
    const denied = await denyIfMissing("items:write");
    if (denied) return denied;
    const itemId = decodeURIComponent(itemPatchMatch[1]);
    if (!EDGE_ITEM_MAP.has(itemId)) {
      return jResp(404, { error: "Không tìm thấy vật phẩm trong catalog." }, cors);
    }
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || !isRec(body)) return jResp(400, { error: "Dữ liệu cập nhật vật phẩm không hợp lệ." }, cors);
    const { data: existing } = await admin.from("item_catalog_overrides").select("*").eq("item_id", itemId).maybeSingle();
    const enabled = typeof body.enabled === "boolean" ? body.enabled : (existing?.enabled ?? true);
    const tradable = typeof body.tradable === "boolean" ? body.tradable : (existing?.tradable ?? true);
    const buyPrice =
      body.buyPrice === null || (typeof body.buyPrice === "number" && Number.isInteger(body.buyPrice) && body.buyPrice >= 0)
        ? body.buyPrice
        : (existing?.buy_price ?? null);
    const sellPrice =
      body.sellPrice === null || (typeof body.sellPrice === "number" && Number.isInteger(body.sellPrice) && body.sellPrice >= 0)
        ? body.sellPrice
        : (existing?.sell_price ?? null);
    const notes = typeof body.notes === "string" ? sanitizeText(body.notes, 500) : String(existing?.notes ?? "");

    const { data: saved, error } = await admin
      .from("item_catalog_overrides")
      .upsert({
        item_id: itemId,
        enabled,
        buy_price: buyPrice,
        sell_price: sellPrice,
        tradable,
        notes,
        updated_by: actor.userId,
        updated_at: nowIso,
      }, { onConflict: "item_id" })
      .select("*")
      .single();
    if (error || !saved) return jResp(500, { error: error?.message ?? "Không lưu được override." }, cors);

    await recordAudit(admin, actor, {
      action: "update_item_override",
      targetType: "item",
      targetId: itemId,
      details: { enabled, buyPrice, sellPrice, tradable, notes },
    });
    return jResp(200, {
      override: {
        itemId: String(saved.item_id),
        enabled: Boolean(saved.enabled),
        buyPrice: (saved.buy_price ?? null) as number | null,
        sellPrice: (saved.sell_price ?? null) as number | null,
        tradable: Boolean(saved.tradable),
        notes: String(saved.notes ?? ""),
        updatedBy: (saved.updated_by ?? null) as string | null,
        updatedAt: String(saved.updated_at),
      },
    }, cors);
  }

  if (req.method === "POST" && path === "/api/admin/rewards/send") {
    const denied = await denyIfMissing("rewards:send");
    if (denied) return denied;
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || !isRec(body)) return jResp(400, { error: "Dữ liệu gửi quà không hợp lệ." }, cors);

    const subject = sanitizeText(body.subject, 120);
    const mailBody = sanitizeText(body.body, 2000);
    if (!subject || !mailBody) {
      return jResp(400, { error: "Tiêu đề và nội dung thư quà tặng không được để trống." }, cors);
    }
    const mailType = typeof body.mailType === "string" && VALID_MAIL_TYPES.has(body.mailType) ? body.mailType : "admin";
    const expiresInDays = typeof body.expiresInDays === "number" && body.expiresInDays >= 1 && body.expiresInDays <= 90
      ? Math.floor(body.expiresInDays)
      : 14;
    const expiresAt = new Date(nowMs + expiresInDays * MS_PER_DAY).toISOString();

    const rawAtts = Array.isArray(body.attachments) ? body.attachments.filter(isRec) : [];
    if (rawAtts.length > 12) {
      return jResp(400, { error: "Mỗi thư chỉ đính kèm tối đa 12 phần thưởng." }, cors);
    }
    let goldTotal = 0;
    const items: Array<{ defId: string; qty: number; enhanceLevel?: number }> = [];
    for (const att of rawAtts) {
      if (att.kind === "currency") {
        const amt = Math.floor(Number(att.amount ?? 0) || 0);
        if (amt < 1) return jResp(400, { error: "Số lượng tiền thưởng phải >= 1." }, cors);
        if (att.currency === "prism_shards") {
          items.push({ defId: "mat_prism_shard", qty: amt });
        } else {
          goldTotal += amt;
        }
      } else if (att.kind === "item") {
        const defId = String(att.defId ?? "").trim();
        const qty = Math.floor(Number(att.qty ?? 1) || 1);
        if (!EDGE_ITEM_MAP.has(defId) || qty < 1) {
          return jResp(400, { error: `Vật phẩm đính kèm không hợp lệ: ${defId}` }, cors);
        }
        const enh = typeof att.enhanceLevel === "number" ? Math.max(0, Math.min(10, Math.floor(att.enhanceLevel))) : 0;
        items.push({ defId, qty, ...(enh > 0 ? { enhanceLevel: enh } : {}) });
      }
    }

    const targetMode = typeof body.targetMode === "string" ? body.targetMode : "";
    const targetIds = new Set<string>();
    if (targetMode === "online") {
      const all = await buildAllPlayerSummaries();
      for (const p of all) {
        if (p.online) targetIds.add(p.userId);
      }
    } else if (targetMode === "all") {
      const { data: profs } = await admin.from("profiles").select("id").limit(500);
      for (const p of profs ?? []) targetIds.add(String(p.id));
    } else if (targetMode === "single" || targetMode === "group") {
      const explicitIds = Array.isArray(body.targetUserIds) ? body.targetUserIds : [];
      for (const id of explicitIds) {
        if (typeof id === "string" && UUID_RE.test(id.trim())) targetIds.add(id.trim());
      }
      const names = Array.isArray(body.targetUsernames) ? body.targetUsernames : [];
      for (const rawName of names) {
        if (typeof rawName !== "string" || !rawName.trim()) continue;
        const cleanName = rawName.trim();
        if (UUID_RE.test(cleanName)) {
          targetIds.add(cleanName);
          continue;
        }
        const { data: prof } = await admin
          .from("profiles")
          .select("id")
          .ilike("username", cleanName.replace(/[\\%_]/g, (c) => `\\${c}`))
          .limit(1)
          .maybeSingle();
        if (!prof?.id) return jResp(404, { error: `Không tìm thấy người chơi "${cleanName}".` }, cors);
        targetIds.add(String(prof.id));
      }
    } else {
      return jResp(400, { error: "Chế độ chọn người nhận không hợp lệ." }, cors);
    }

    if (targetIds.size === 0) {
      return jResp(400, { error: "Không có người nhận hợp lệ nào để gửi quà." }, cors);
    }
    if (targetIds.size > 500) {
      return jResp(400, { error: "Mỗi đợt gửi quà tối đa 500 người nhận." }, cors);
    }

    const rawIdem = req.headers.get("idempotency-key") ?? "";
    const batchId = UUID_RE.test(rawIdem) ? rawIdem : crypto.randomUUID();
    const mails = [];
    let deliveredCount = 0;
    let skippedCount = 0;

    for (const recipientId of targetIds) {
      const { data: mailRes, error } = await admin.rpc("send_player_mail", {
        p_user_id: recipientId,
        p_source_kind: mailType === "admin" ? "admin" : mailType,
        p_source_ref: batchId,
        p_title: subject,
        p_body: mailBody,
        p_attachments: { gold: goldTotal, items },
        p_expires_at: expiresAt,
      });
      if (error || !isRec(mailRes)) {
        return jResp(400, { error: error?.message ?? "Không gửi được thư quà tặng." }, cors);
      }
      if (mailRes.deduplicated) skippedCount += 1;
      else deliveredCount += 1;
      if (isRec(mailRes.mail)) {
        mails.push(mapPlayerMailToAdminLegacy({
          id: mailRes.mail.id,
          user_id: mailRes.mail.userId,
          source_kind: mailRes.mail.sourceKind,
          source_ref: mailRes.mail.sourceRef,
          title: mailRes.mail.title,
          body: mailRes.mail.body,
          attachments: mailRes.mail.attachments,
          claimed_attachment_indices: mailRes.mail.claimedAttachmentIndices,
          gold_claimed: mailRes.mail.goldClaimed,
          read_at: mailRes.mail.readAt,
          claimed_at: mailRes.mail.claimedAt,
          expires_at: mailRes.mail.expiresAt,
          created_at: mailRes.mail.createdAt,
        }, nowMs));
      }
    }

    await recordAudit(admin, actor, {
      action: "send_mailbox_reward",
      targetType: "mailbox_batch",
      targetId: batchId,
      details: {
        targetMode,
        recipientCount: targetIds.size,
        deliveredCount,
        skippedCount,
        mailType,
        subject,
      },
    });

    return jResp(201, {
      batchId,
      recipientCount: targetIds.size,
      deliveredCount,
      skippedCount,
      notifiedOnlineCount: 0,
      mails,
    }, cors);
  }

  if (req.method === "GET" && path === "/api/admin/rewards/history") {
    const denied = await denyIfMissing("monitoring:read");
    if (denied) return denied;
    const [{ data: p7Rows }, { data: legacyRows }] = await Promise.all([
      admin.from("player_mailbox").select("*").order("created_at", { ascending: false }).limit(80),
      admin.from("mailbox_messages").select("*").is("deleted_at", null).order("created_at", { ascending: false }).limit(80),
    ]);
    const deliveries = [
      ...(p7Rows ?? []).map((r) => mapPlayerMailToAdminLegacy(r as Record<string, unknown>, nowMs)),
      ...(legacyRows ?? []).map((r) => mapLegacyMailRow(r as Record<string, unknown>)),
    ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 100);
    return jResp(200, { deliveries }, cors);
  }

  if (req.method === "GET" && path === "/api/admin/audit-logs") {
    const denied = await denyIfMissing("audit:read");
    if (denied) return denied;
    const actionFilter = (url.searchParams.get("action") ?? "").trim().toLowerCase();
    const actorFilter = (url.searchParams.get("actor") ?? "").trim().toLowerCase();
    const limitRaw = Number(url.searchParams.get("limit") ?? 100);
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, Math.floor(limitRaw))) : 100;
    const { data: rows } = await admin
      .from("admin_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    const logs = (rows ?? [])
      .map((r) => mapAuditRow(r as Record<string, unknown>))
      .filter((l) =>
        (!actionFilter || l.action.toLowerCase().includes(actionFilter)) &&
        (!actorFilter || l.actorUsername.toLowerCase().includes(actorFilter))
      )
      .slice(0, limit);
    return jResp(200, { logs }, cors);
  }

  if (req.method === "GET" && path === "/api/admin/monitoring/anomalies") {
    const denied = await denyIfMissing("monitoring:read");
    if (denied) return denied;
    const category = (url.searchParams.get("category") ?? "").trim();
    const limitRaw = Number(url.searchParams.get("limit") ?? 80);
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, Math.floor(limitRaw))) : 80;
    let query = admin.from("system_events").select("*").order("created_at", { ascending: false }).limit(limit);
    if (category) query = query.eq("category", category);
    const { data: rows } = await query;
    return jResp(200, {
      events: (rows ?? []).map((r) => mapSystemEventRow(r as Record<string, unknown>)),
    }, cors);
  }

  return jResp(404, { error: "Admin endpoint not found." }, cors);
}
