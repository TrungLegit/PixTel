declare const __APP_VERSION__: string | undefined;

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "2.0.0";

export const RENAME_TICKET_ITEM_ID = "rename_ticket";
export const RENAME_TICKET_PRICE = 500;

const rawEnv =
  typeof import.meta !== "undefined" && typeof import.meta.env === "object"
    ? import.meta.env
    : undefined;

let runtimeOnboardingOverride: boolean | null = null;

export function setOnboardingEnabledOverride(enabled: boolean | null): void {
  runtimeOnboardingOverride = enabled;
}

export function isOnboardingEnabled(): boolean {
  if (runtimeOnboardingOverride !== null) return runtimeOnboardingOverride;
  if (rawEnv?.VITE_ONBOARDING_ENABLED === "false") return false;
  if (typeof window !== "undefined" && window.location?.search) {
    try {
      const qp = new URLSearchParams(window.location.search).get("onboarding");
      if (qp === "0" || qp === "false") return false;
      if (qp === "1" || qp === "true") return true;
    } catch {
      // Ignore malformed query strings
    }
  }
  return true;
}

export const ONBOARDING_ENABLED: boolean = isOnboardingEnabled();
