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

export function requireApiBase(): string {
  if (API_CONFIG_ERROR) {
    throw new Error(API_CONFIG_ERROR);
  }
  return API_BASE;
}
