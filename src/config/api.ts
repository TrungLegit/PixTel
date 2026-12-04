const rawEnv = typeof import.meta !== "undefined" && typeof import.meta.env === "object" ? import.meta.env : undefined;

function normalizeApiBase(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  return trimmed.replace(/\/api$/i, "");
}

export function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return normalized === "localhost" || normalized === "127.0.0.1" || normalized === "::1";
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

export function requireApiBase(): string {
  if (API_CONFIG_ERROR) {
    throw new Error(API_CONFIG_ERROR);
  }
  return API_BASE;
}

export function assertSecureTransport(url: URL, featureLabel: string): void {
  const pageHostname = typeof window !== "undefined" ? window.location.hostname : "127.0.0.1";
  if (url.protocol !== "https:" && !isLoopbackHost(pageHostname) && !isLoopbackHost(url.hostname)) {
    throw new Error(`${featureLabel} yêu cầu kết nối HTTPS để bảo vệ phiên.`);
  }
}

export function resolveAuthRedirectUrl(currentHref?: string, baseUrl?: string): string {
  const href =
    currentHref ??
    (typeof window !== "undefined" ? window.location.href : "http://127.0.0.1:5173/");
  const current = new URL(href);
  current.search = "";
  current.hash = "";
  const rawBase = (baseUrl ?? rawEnv?.BASE_URL ?? "./").trim();
  if (rawBase.startsWith("/")) {
    return new URL(rawBase, current.origin).toString();
  }
  if (!current.pathname.endsWith("/")) {
    const lastSeg = current.pathname.split("/").pop() ?? "";
    if (lastSeg && !lastSeg.includes(".")) {
      current.pathname = `${current.pathname}/`;
    }
  }
  const normalizedRelative = !rawBase || rawBase === "." || rawBase === "./" ? "./" : rawBase;
  return new URL(normalizedRelative, current).toString();
}
