const rawEnv = typeof import.meta !== "undefined" && typeof import.meta.env === "object" ? import.meta.env : undefined;

const API_URL_OVERRIDE_KEY = "pixtel_api_url_override_v1";

export function normalizeApiBase(raw: string | undefined | null): string {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  return trimmed.replace(/\/api$/i, "");
}

function readRuntimeApiOverride(): string {
  try {
    if (typeof localStorage === "undefined") return "";
    return normalizeApiBase(localStorage.getItem(API_URL_OVERRIDE_KEY));
  } catch {
    return "";
  }
}

export function setRuntimeApiOverride(rawUrl: string): string {
  const normalized = normalizeApiBase(rawUrl);
  try {
    if (typeof localStorage !== "undefined") {
      if (normalized) localStorage.setItem(API_URL_OVERRIDE_KEY, normalized);
      else localStorage.removeItem(API_URL_OVERRIDE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return normalized;
}

export function getRuntimeApiOverride(): string {
  return readRuntimeApiOverride();
}

export const API_BASE = normalizeApiBase(rawEnv?.VITE_API_URL);

export function getApiBase(): string {
  return readRuntimeApiOverride() || API_BASE;
}

export function hasBackendApi(): boolean {
  if (getApiBase()) return true;
  // In local Vite dev mode (!PROD), relative /api requests or local server can be used
  return !rawEnv?.PROD;
}

export function getWsBase(): string {
  const explicitWs = (rawEnv?.VITE_WS_URL ?? "").trim().replace(/\/+$/, "");
  const override = readRuntimeApiOverride();
  if (override) {
    return override.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
  }
  if (explicitWs) return explicitWs;
  if (API_BASE) {
    return API_BASE.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
  }
  return "ws://127.0.0.1:8787";
}

export const WS_BASE = getWsBase();

export const API_CONFIG_ERROR =
  rawEnv?.PROD && !API_BASE
    ? "Chưa cấu hình VITE_API_URL cho bản production. Vui lòng thiết lập biến môi trường VITE_API_URL."
    : null;

export function requireApiBase(): string {
  const active = getApiBase();
  if (rawEnv?.PROD && !active) {
    throw new Error(
      "Chưa cấu hình máy chủ Backend (VITE_API_URL). Hãy triển khai server lên Render và thêm VITE_API_URL vào GitHub Secrets/Variables (hoặc nhập URL máy chủ tại trang Admin)."
    );
  }
  return active;
}
