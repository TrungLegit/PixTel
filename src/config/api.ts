const rawEnv = typeof import.meta !== "undefined" && typeof import.meta.env === "object" ? import.meta.env : undefined;
const rawEnvRecord = rawEnv as Record<string, unknown> | undefined;

const API_URL_OVERRIDE_KEY = "pixtel_api_url_override_v1";

export function normalizeApiBase(raw: string | undefined | null): string {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  return trimmed.replace(/\/api$/i, "");
}

export const EXPLICIT_API_BASE = normalizeApiBase(rawEnv?.VITE_API_URL);

export const EXPLICIT_WS_BASE = (rawEnv?.VITE_WS_URL ?? "").trim().replace(/\/+$/, "");

export const EXPLICIT_COOP_WS_URL =
  typeof rawEnvRecord?.VITE_COOP_WS_URL === "string"
    ? rawEnvRecord.VITE_COOP_WS_URL.trim().replace(/\/+$/, "")
    : "";

const EXPLICIT_SERVER_BASE = normalizeApiBase(rawEnv?.VITE_SERVER_URL);

const RAW_ALLOWED_API_HOSTS =
  typeof rawEnvRecord?.VITE_ALLOWED_API_HOSTS === "string" ? rawEnvRecord.VITE_ALLOWED_API_HOSTS : "";

export const SUPABASE_URL_BASE = normalizeApiBase(rawEnv?.VITE_SUPABASE_URL);

export const SUPABASE_FUNCTIONS_API_BASE = SUPABASE_URL_BASE
  ? `${SUPABASE_URL_BASE}/functions/v1/pixtel-api`
  : "";

function parseAllowedHostEntry(raw: string): string[] {
  const clean = raw.trim().toLowerCase().replace(/\/+$/, "");
  if (!clean || clean.includes("*")) return [];
  if (clean.includes("://")) {
    try {
      const parsed = new URL(clean);
      return [parsed.host.toLowerCase(), parsed.hostname.toLowerCase()];
    } catch {
      return [];
    }
  }
  return [clean];
}

function buildAllowedHostSet(extraHosts?: string[]): Set<string> {
  const out = new Set<string>();
  const entries = [...RAW_ALLOWED_API_HOSTS.split(","), ...(extraHosts ?? [])];
  for (const item of entries) {
    for (const host of parseAllowedHostEntry(item)) {
      if (host) out.add(host);
    }
  }
  return out;
}

function buildConfiguredOrigins(mode: "api" | "ws"): Set<string> {
  const out = new Set<string>();
  const rawList = [
    EXPLICIT_API_BASE,
    EXPLICIT_SERVER_BASE,
    EXPLICIT_WS_BASE,
    EXPLICIT_COOP_WS_URL,
    SUPABASE_FUNCTIONS_API_BASE,
    SUPABASE_URL_BASE,
  ];
  for (const raw of rawList) {
    const clean = raw.trim();
    if (!clean) continue;
    try {
      const parsed = new URL(clean);
      if (mode === "api") {
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          out.add(parsed.origin);
        } else if (parsed.protocol === "wss:" || parsed.protocol === "ws:") {
          out.add(parsed.origin.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:"));
        }
      } else {
        if (parsed.protocol === "wss:" || parsed.protocol === "ws:") {
          out.add(parsed.origin);
        } else if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          out.add(parsed.origin.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:"));
        }
      }
    } catch {
      // Ignore malformed build env entries
    }
  }
  return out;
}

function isOverrideTargetAllowed(
  parsed: URL,
  mode: "api" | "ws",
  ctx: { pageProtocol: string; pageHostname: string; pageOrigin: string },
  extraAllowedHosts?: string[]
): boolean {
  const pageIsLoopback = Boolean(ctx.pageHostname) && isLoopbackHost(ctx.pageHostname);
  if (isLoopbackHost(parsed.hostname)) {
    return pageIsLoopback;
  }
  if (ctx.pageOrigin) {
    const expectedSameOrigin =
      mode === "ws"
        ? ctx.pageOrigin.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:")
        : ctx.pageOrigin;
    if (parsed.origin === expectedSameOrigin) {
      return true;
    }
  }
  if (buildConfiguredOrigins(mode).has(parsed.origin)) {
    return true;
  }
  const allowedHosts = buildAllowedHostSet(extraAllowedHosts);
  if (
    allowedHosts.has(parsed.host.toLowerCase()) ||
    allowedHosts.has(parsed.hostname.toLowerCase())
  ) {
    return true;
  }
  return false;
}

function getLocationContext(opts?: {
  pageProtocol?: string;
  pageHostname?: string;
  pageOrigin?: string;
  search?: string;
}): { pageProtocol: string; pageHostname: string; pageOrigin: string; search: string } {
  const winLoc = typeof window !== "undefined" ? window.location : undefined;
  const pageProtocol = opts?.pageProtocol ?? (winLoc?.protocol || "http:");
  const pageHostname = opts?.pageHostname ?? (winLoc?.hostname || "127.0.0.1");
  const fallbackOrigin = pageHostname ? `${pageProtocol}//${pageHostname}` : "http://127.0.0.1";
  const pageOrigin =
    opts?.pageOrigin ??
    (winLoc?.origin && winLoc.origin !== "null" ? winLoc.origin : fallbackOrigin);
  const search = opts?.search ?? (winLoc?.search || "");
  return { pageProtocol, pageHostname, pageOrigin, search };
}

export function validateApiOverrideUrl(
  rawUrl: string | undefined | null,
  opts?: { pageProtocol?: string; pageHostname?: string; pageOrigin?: string; allowedHosts?: string[] }
): string {
  const clean = (rawUrl ?? "").trim();
  if (!clean || /[\u0000-\u001f\u007f]/.test(clean) || clean.startsWith("//")) return "";
  const ctx = getLocationContext(opts);
  let parsed: URL;
  try {
    parsed = clean.startsWith("/") ? new URL(clean, ctx.pageOrigin) : new URL(clean);
  } catch {
    return "";
  }
  if (parsed.username || parsed.password) return "";
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";

  const httpsPublic = isHttpsPublicPage(ctx);
  if (httpsPublic) {
    if (parsed.protocol !== "https:" || isLoopbackHost(parsed.hostname)) return "";
  } else if (parsed.protocol === "http:") {
    const sameOrigin = Boolean(ctx.pageOrigin) && parsed.origin === ctx.pageOrigin;
    if (!isLoopbackHost(parsed.hostname) && !sameOrigin) return "";
  }
  if (!isOverrideTargetAllowed(parsed, "api", ctx, opts?.allowedHosts)) return "";

  const pathPart = parsed.pathname === "/" ? "" : parsed.pathname;
  return normalizeApiBase(`${parsed.origin}${pathPart}`);
}

export function validateWsOverrideUrl(
  rawUrl: string | undefined | null,
  opts?: { pageProtocol?: string; pageHostname?: string; pageOrigin?: string; allowedHosts?: string[] }
): string {
  const clean = (rawUrl ?? "").trim();
  if (!clean || /[\u0000-\u001f\u007f]/.test(clean) || clean.startsWith("//")) return "";
  const ctx = getLocationContext(opts);
  let parsed: URL;
  try {
    if (clean.startsWith("/")) {
      const wsBaseOrigin = ctx.pageOrigin.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
      parsed = new URL(clean, wsBaseOrigin);
    } else {
      parsed = new URL(clean);
    }
  } catch {
    return "";
  }
  if (parsed.username || parsed.password) return "";
  if (parsed.protocol !== "wss:" && parsed.protocol !== "ws:") return "";

  const httpsPublic = isHttpsPublicPage(ctx);
  if (httpsPublic) {
    if (parsed.protocol !== "wss:" || isLoopbackHost(parsed.hostname)) return "";
  } else if (parsed.protocol === "ws:") {
    const sameHost =
      Boolean(ctx.pageHostname) &&
      parsed.hostname.toLowerCase() === ctx.pageHostname.toLowerCase();
    if (!isLoopbackHost(parsed.hostname) && !sameHost) return "";
  }
  if (!isOverrideTargetAllowed(parsed, "ws", ctx, opts?.allowedHosts)) return "";

  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  return `${parsed.origin}${cleanPath}`;
}

export function getQueryApiOverride(
  search?: string,
  opts?: { pageProtocol?: string; pageHostname?: string; pageOrigin?: string; allowedHosts?: string[] }
): string {
  const rawSearch = search ?? getLocationContext(opts).search;
  if (!rawSearch) return "";
  try {
    const params = new URLSearchParams(rawSearch);
    return validateApiOverrideUrl(params.get("api"), opts);
  } catch {
    return "";
  }
}

export function getQueryWsOverride(
  search?: string,
  opts?: { pageProtocol?: string; pageHostname?: string; pageOrigin?: string; allowedHosts?: string[] }
): string {
  const rawSearch = search ?? getLocationContext(opts).search;
  if (!rawSearch) return "";
  try {
    const params = new URLSearchParams(rawSearch);
    return validateWsOverrideUrl(params.get("ws"), opts);
  } catch {
    return "";
  }
}

let memoryRuntimeApiOverride = "";

function readStoredApiOverride(): string {
  try {
    if (typeof localStorage !== "undefined") {
      const normalized = normalizeApiBase(localStorage.getItem(API_URL_OVERRIDE_KEY));
      if (!normalized) return "";
      if (isHttpsPublicPage() && (isLoopbackEndpointUrl(normalized) || /^http:/i.test(normalized))) {
        return "";
      }
      return normalized;
    }
  } catch {
    // Fall back to in-memory override below
  }
  if (!memoryRuntimeApiOverride) return "";
  if (
    isHttpsPublicPage() &&
    (isLoopbackEndpointUrl(memoryRuntimeApiOverride) || /^http:/i.test(memoryRuntimeApiOverride))
  ) {
    return "";
  }
  return memoryRuntimeApiOverride;
}

function readRuntimeApiOverride(): string {
  return getQueryApiOverride() || readStoredApiOverride();
}

export function setRuntimeApiOverride(rawUrl: string): string {
  const normalized = normalizeApiBase(rawUrl);
  memoryRuntimeApiOverride = normalized;
  try {
    if (typeof localStorage !== "undefined") {
      if (normalized) localStorage.setItem(API_URL_OVERRIDE_KEY, normalized);
      else localStorage.removeItem(API_URL_OVERRIDE_KEY);
    }
  } catch {
    // Ignore storage errors; memoryRuntimeApiOverride keeps fallback active
  }
  return normalized;
}

export function getRuntimeApiOverride(): string {
  return readRuntimeApiOverride();
}

export const API_BASE = readRuntimeApiOverride() || EXPLICIT_API_BASE || SUPABASE_FUNCTIONS_API_BASE;

export function isLoopbackEndpointUrl(rawUrl: string): boolean {
  const clean = rawUrl.trim();
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    return isLoopbackHost(parsed.hostname);
  } catch {
    return false;
  }
}

export function isHttpsPublicPage(opts?: { pageProtocol?: string; pageHostname?: string }): boolean {
  const pageProtocol =
    opts?.pageProtocol ??
    (typeof window !== "undefined" && window.location?.protocol ? window.location.protocol : "http:");
  const pageHostname =
    opts?.pageHostname ??
    (typeof window !== "undefined" && window.location?.hostname ? window.location.hostname : "127.0.0.1");
  return pageProtocol === "https:" && !isLoopbackHost(pageHostname);
}

export function getApiBase(): string {
  const override = readRuntimeApiOverride();
  if (override) return override;
  if (isHttpsPublicPage() && (isLoopbackEndpointUrl(EXPLICIT_API_BASE) || /^http:/i.test(EXPLICIT_API_BASE))) {
    return SUPABASE_FUNCTIONS_API_BASE || "";
  }
  return EXPLICIT_API_BASE || SUPABASE_FUNCTIONS_API_BASE;
}

export function hasBackendApi(): boolean {
  if (getApiBase()) return true;
  return !rawEnv?.PROD;
}

export function getDedicatedServerApiBase(): string {
  const override = readRuntimeApiOverride();
  if (override) {
    if (SUPABASE_FUNCTIONS_API_BASE && override === SUPABASE_FUNCTIONS_API_BASE) {
      return "";
    }
    return override;
  }
  if (isHttpsPublicPage() && (isLoopbackEndpointUrl(EXPLICIT_API_BASE) || /^http:/i.test(EXPLICIT_API_BASE))) {
    return "";
  }
  return EXPLICIT_API_BASE;
}

export function hasDedicatedServerApi(): boolean {
  if (getDedicatedServerApiBase()) return true;
  return !rawEnv?.PROD;
}

export function getWsBase(): string {
  const queryWs = getQueryWsOverride();
  if (queryWs) return queryWs;
  const override = readRuntimeApiOverride();
  if (override) {
    return override.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
  }
  if (!isHttpsPublicPage() || (!isLoopbackEndpointUrl(EXPLICIT_WS_BASE) && !/^ws:/i.test(EXPLICIT_WS_BASE))) {
    if (EXPLICIT_WS_BASE) return EXPLICIT_WS_BASE;
  }
  if (!isHttpsPublicPage() || (!isLoopbackEndpointUrl(EXPLICIT_API_BASE) && !/^http:/i.test(EXPLICIT_API_BASE))) {
    if (EXPLICIT_API_BASE) {
      return EXPLICIT_API_BASE.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
    }
  }
  return "ws://127.0.0.1:8787";
}

export function getCoopWsUrl(): string {
  const queryWs = getQueryWsOverride();
  if (queryWs) return queryWs;
  if (
    EXPLICIT_COOP_WS_URL &&
    (!isHttpsPublicPage() || (!isLoopbackEndpointUrl(EXPLICIT_COOP_WS_URL) && !/^ws:/i.test(EXPLICIT_COOP_WS_URL)))
  ) {
    return EXPLICIT_COOP_WS_URL;
  }
  return getWsBase();
}

export const WS_BASE = getWsBase();

export function isGatewayWsConfigured(opts?: {
  explicitWsUrl?: string;
  explicitApiUrl?: string;
  pageProtocol?: string;
  pageHostname?: string;
}): boolean {
  if (
    opts?.explicitWsUrl === undefined &&
    opts?.explicitApiUrl === undefined &&
    (Boolean(getQueryWsOverride()) || Boolean(readRuntimeApiOverride()))
  ) {
    return true;
  }
  const httpsPublic = isHttpsPublicPage(opts);
  const explicitWs =
    opts?.explicitWsUrl !== undefined ? opts.explicitWsUrl.trim().replace(/\/+$/, "") : EXPLICIT_WS_BASE;
  if (explicitWs) {
    if (!httpsPublic || (!isLoopbackEndpointUrl(explicitWs) && !/^ws:/i.test(explicitWs))) {
      return true;
    }
  }
  const explicitApi =
    opts?.explicitApiUrl !== undefined ? normalizeApiBase(opts.explicitApiUrl) : EXPLICIT_API_BASE;
  if (explicitApi) {
    if (!httpsPublic || (!isLoopbackEndpointUrl(explicitApi) && !/^http:/i.test(explicitApi))) {
      return true;
    }
  }

  if (httpsPublic) {
    return false;
  }
  return true;
}

export function resolveApiBase(opts?: {
  prod?: boolean;
  explicitApiUrl?: string;
  supabaseUrl?: string;
}): string {
  const explicit = opts?.explicitApiUrl !== undefined ? normalizeApiBase(opts.explicitApiUrl) : EXPLICIT_API_BASE;
  const sb = opts?.supabaseUrl !== undefined ? normalizeApiBase(opts.supabaseUrl) : SUPABASE_URL_BASE;
  if (explicit) {
    if (opts?.prod && isLoopbackEndpointUrl(explicit) && sb) {
      return `${sb}/functions/v1/pixtel-api`;
    }
    return explicit;
  }
  return sb ? `${sb}/functions/v1/pixtel-api` : "";
}

export const API_CONFIG_ERROR =
  rawEnv?.PROD && !API_BASE
    ? "Chưa cấu hình VITE_API_URL hoặc VITE_SUPABASE_URL cho bản production."
    : null;

export function requireApiBase(): string {
  const active = getApiBase();
  if (rawEnv?.PROD && !active) {
    throw new Error(
      "Chưa cấu hình VITE_API_URL hoặc VITE_SUPABASE_URL cho bản production."
    );
  }
  return active;
}

export function isLoopbackHost(hostname: string): boolean {
  const clean = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return clean === "localhost" || clean === "127.0.0.1" || clean === "::1";
}

export function assertSecureTransport(url: URL, featureLabel = "Tính năng trực tuyến"): void {
  const pageHost = typeof window !== "undefined" && window.location ? window.location.hostname : "";
  if (url.protocol !== "https:" && !isLoopbackHost(url.hostname) && !(pageHost && isLoopbackHost(pageHost))) {
    throw new Error(`${featureLabel} yêu cầu kết nối HTTPS để bảo vệ phiên đăng nhập.`);
  }
}

export async function fetchApiWithFallback(
  path: string,
  init: RequestInit = {},
  opts: { fetchFn?: typeof fetch; baseHref?: string; featureLabel?: string } = {}
): Promise<Response> {
  const doFetch = opts.fetchFn ?? fetch;
  const baseHref =
    opts.baseHref ??
    (typeof window !== "undefined" && window.location?.href ? window.location.href : "http://127.0.0.1:5173/");
  const primaryBase = requireApiBase();
  const primaryUrl = new URL(`${primaryBase}${path}`, baseHref);
  assertSecureTransport(primaryUrl, opts.featureLabel ?? "Dịch vụ trực tuyến");

  try {
    return await doFetch(primaryUrl, init);
  } catch (err) {
    const canFallbackToEdge =
      !opts.fetchFn &&
      Boolean(EXPLICIT_API_BASE || readRuntimeApiOverride()) &&
      Boolean(SUPABASE_FUNCTIONS_API_BASE) &&
      SUPABASE_FUNCTIONS_API_BASE !== primaryBase &&
      isLoopbackHost(primaryUrl.hostname) &&
      err instanceof TypeError;
    if (!canFallbackToEdge) throw err;
    const edgeUrl = new URL(`${SUPABASE_FUNCTIONS_API_BASE}${path}`, baseHref);
    assertSecureTransport(edgeUrl, opts.featureLabel ?? "Dịch vụ trực tuyến");
    return await doFetch(edgeUrl, init);
  }
}

/**
 * Returns a clean redirect URL stripped of legacy OAuth/recovery parameters and safe under Vite relative `base: "./"`.
 */
export function resolveAuthRedirectUrl(href?: string): string {
  const raw = href ?? (typeof window !== "undefined" && window.location?.href ? window.location.href : "");
  if (!raw) return "http://127.0.0.1:5173/";
  try {
    const parsed = new URL(raw);
    parsed.hash = "";
    parsed.searchParams.delete("code");
    parsed.searchParams.delete("error");
    parsed.searchParams.delete("error_code");
    parsed.searchParams.delete("error_description");
    parsed.searchParams.delete("token_hash");
    parsed.searchParams.delete("type");
    if (!parsed.pathname.endsWith("/")) {
      const idx = parsed.pathname.lastIndexOf("/");
      parsed.pathname = idx >= 0 ? parsed.pathname.slice(0, idx + 1) : "/";
    }
    return parsed.toString();
  } catch {
    return raw;
  }
}
