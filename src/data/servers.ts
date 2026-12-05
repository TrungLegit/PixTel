import type { ServerInfo } from "../net/authApi";
import { isHttpsPublicPage, isLoopbackEndpointUrl } from "../config/api";

export const LOCAL_OFFLINE_SERVER_ID = "local_offline";
export const ONLINE_SERVER_ID = "online_primary";
const DEFAULT_LOCAL_SERVER_NAME = "Máy chủ Cục bộ (Offline)";

const rawEnv =
  typeof import.meta !== "undefined" && typeof import.meta.env === "object"
    ? import.meta.env
    : undefined;

export function getConfiguredOnlineServerUrl(): string {
  const url = (rawEnv?.VITE_SERVER_URL ?? "").trim().replace(/\/+$/, "");
  if (url && isHttpsPublicPage() && isLoopbackEndpointUrl(url)) {
    return "";
  }
  return url;
}

export function getDefaultServers(onlineUrl = getConfiguredOnlineServerUrl()): ServerInfo[] {
  const list: ServerInfo[] = [
    {
      id: LOCAL_OFFLINE_SERVER_ID,
      name: DEFAULT_LOCAL_SERVER_NAME,
      kind: "local",
      status: "available",
    },
  ];
  if (onlineUrl) {
    list.push({
      id: ONLINE_SERVER_ID,
      name: "Aethel-16 Realm (Online)",
      kind: "online",
      url: onlineUrl,
      status: "available",
    });
  }
  return list;
}

export async function fetchAvailableServers(
  onlineUrl = getConfiguredOnlineServerUrl(),
  fetchFn: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<ServerInfo[]> {
  const defaults = getDefaultServers(onlineUrl);
  if (!onlineUrl) return defaults;

  try {
    const res = await fetchFn(`${onlineUrl}/api/v1/servers`, {
      method: "GET",
      signal,
    });
    if (!res.ok) return defaults;
    const data = (await res.json().catch(() => null)) as
      | { servers?: Array<Partial<ServerInfo>> }
      | null;
    if (!data?.servers || !Array.isArray(data.servers) || data.servers.length === 0) {
      return defaults;
    }
    const remoteServers: ServerInfo[] = data.servers
      .filter((s) => typeof s.id === "string" && typeof s.name === "string")
      .map((s) => ({
        id: s.id as string,
        name: s.name as string,
        kind: "online" as const,
        url: onlineUrl,
        status: s.status ?? "available",
        ...(typeof s.onlinePlayers === "number" ? { onlinePlayers: s.onlinePlayers } : {}),
        ...(typeof s.capacity === "number" ? { capacity: s.capacity } : {}),
      }));
    return [defaults[0], ...remoteServers];
  } catch {
    return defaults.map((s) =>
      s.kind === "online" ? { ...s, status: "offline" as const } : s
    );
  }
}
