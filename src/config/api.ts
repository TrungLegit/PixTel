const rawEnv = typeof import.meta !== "undefined" && typeof import.meta.env === "object" ? import.meta.env : undefined;

function normalizeApiBase(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  return trimmed.replace(/\/api$/i, "");
}

export const API_BASE = normalizeApiBase(rawEnv?.VITE_API_URL);

export const WS_BASE = (() => {
  const explicitWs = (rawEnv?.VITE_WS_URL ?? "").trim().replace(/\/+$/, "");
  if (explicitWs) return explicitWs;
  if (API_BASE) {
    return API_BASE.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
  }
  return "ws://127.0.0.1:8787";
})();

export const API_CONFIG_ERROR =
  rawEnv?.PROD && !API_BASE
    ? "Chưa cấu hình VITE_API_URL cho bản production. Vui lòng thiết lập biến môi trường VITE_API_URL."
    : null;

export function isLoopbackHost(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase();
  return clean === "localhost" || clean === "127.0.0.1" || clean === "::1" || clean === "[::1]";
}

export function assertSecureTransport(targetUrl: URL, contextLabel = "Dịch vụ tài khoản"): void {
  const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
  const secure = targetUrl.protocol === "https:" || targetUrl.protocol === "wss:";
  if (!secure && !isLoopbackHost(host) && !isLoopbackHost(targetUrl.hostname)) {
    throw new Error(`${contextLabel} yêu cầu kết nối HTTPS/WSS để bảo vệ phiên đăng nhập.`);
  }
}

/**
 * Resolves a clean HTTPS/localhost callback URL for Supabase email confirmation and password recovery.
 * Fixes the Vite `base: "./"` bug (`origin + "./"` producing `https://host./`).
 */
export function resolveAuthRedirectUrl(currentHref?: string): string {
  const fallbackHref =
    currentHref ??
    (typeof window !== "undefined" && window.location?.href ? window.location.href : "http://127.0.0.1:5173/");
  try {
    const pageUrl = new URL(fallbackHref);
    const configuredBase = (rawEnv?.BASE_URL ?? "./").trim() || "./";
    const resolved = configuredBase === "./" || configuredBase === "."
      ? new URL("./", pageUrl)
      : new URL(configuredBase, pageUrl);
    resolved.hash = "";
    for (const authParam of [
      "code",
      "error",
      "error_code",
      "error_description",
      "token_hash",
      "type",
      "access_token",
      "refresh_token",
    ]) {
      resolved.searchParams.delete(authParam);
    }
    return resolved.toString();
  } catch {
    return "http://127.0.0.1:5173/";
  }
}

export function requireApiBase(): string {
  if (API_CONFIG_ERROR) {
    throw new Error(API_CONFIG_ERROR);
  }
  return API_BASE;
}
