import type { ServerInfo } from "../net/authApi";
import {
  SUPABASE_FUNCTIONS_API_BASE,
  getApiBase,
  getDedicatedServerApiBase,
  isHttpsPublicPage,
  isLoopbackEndpointUrl,
} from "../config/api";

export const LOCAL_OFFLINE_SERVER_ID = "local_offline";
export const ONLINE_SERVER_ID = "online_primary";
const DEFAULT_LOCAL_SERVER_NAME = "Máy chủ Cục bộ (Offline)";

const CLOUD_SHARD_DEFS: ReadonlyArray<{ id: string; name: string }> = [
  { id: "aethel-1", name: "Aethel-1 · Khởi Nguyên" },
  { id: "aethel-2", name: "Aethel-2 · Lăng Kính" },
  { id: "aethel-3", name: "Aethel-3 · Rừng Lục Ngọc" },
  { id: "aethel-4", name: "Aethel-4 · Đầm Lầy Tím" },
  { id: "aethel-5", name: "Aethel-5 · Thành Lam Tinh" },
];

const rawEnv =
  typeof import.meta !== "undefined" && typeof import.meta.env === "object"
    ? import.meta.env
    : undefined;

export function getConfiguredOnlineServerUrl(): string {
  const explicitServer = (rawEnv?.VITE_SERVER_URL ?? "").trim().replace(/\/+$/, "");
  const dedicatedApi = getDedicatedServerApiBase();
  const dynamicApi = (() => {
    const api = getApiBase();
    return api && api !== SUPABASE_FUNCTIONS_API_BASE ? api : "";
  })();
  const url = explicitServer || dedicatedApi || dynamicApi;
  if (url && isHttpsPublicPage() && isLoopbackEndpointUrl(url)) {
    return "";
  }
  return url;
}

export function getDefaultServers(
  onlineUrl = getConfiguredOnlineServerUrl(),
  supabaseApiBase = SUPABASE_FUNCTIONS_API_BASE
): ServerInfo[] {
  const localServer: ServerInfo = {
    id: LOCAL_OFFLINE_SERVER_ID,
    name: DEFAULT_LOCAL_SERVER_NAME,
    kind: "local",
    status: "available",
  };

  if (onlineUrl) {
    return [
      {
        id: ONLINE_SERVER_ID,
        name: "Aethel-16 Realm (Online)",
        kind: "online",
        authMode: "remote",
        url: onlineUrl,
        status: "available",
      },
      localServer,
    ];
  }

  const cleanSupabaseBase = supabaseApiBase.trim().replace(/\/+$/, "");
  if (cleanSupabaseBase) {
    const cloudShards: ServerInfo[] = CLOUD_SHARD_DEFS.map((shard) => ({
      id: shard.id,
      name: shard.name,
      kind: "online",
      authMode: "supabase",
      url: cleanSupabaseBase,
      status: "available",
      capacity: 50,
    }));
    return [...cloudShards, localServer];
  }

  return [localServer];
}

export async function fetchAvailableServers(
  onlineUrl = getConfiguredOnlineServerUrl(),
  fetchFn: typeof fetch = fetch,
  signal?: AbortSignal,
  supabaseApiBase = SUPABASE_FUNCTIONS_API_BASE
): Promise<ServerInfo[]> {
  const cleanSupabaseBase = supabaseApiBase.trim().replace(/\/+$/, "");
  const defaults = getDefaultServers(onlineUrl, cleanSupabaseBase);
  const localServer = defaults.find((s) => s.kind === "local") ?? {
    id: LOCAL_OFFLINE_SERVER_ID,
    name: DEFAULT_LOCAL_SERVER_NAME,
    kind: "local" as const,
    status: "available" as const,
  };

  if (onlineUrl) {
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
          authMode: "remote" as const,
          url: onlineUrl,
          status: s.status ?? "available",
          ...(typeof s.onlinePlayers === "number" ? { onlinePlayers: s.onlinePlayers } : {}),
          ...(typeof s.capacity === "number" ? { capacity: s.capacity } : {}),
        }));
      return [...remoteServers, localServer];
    } catch {
      return defaults.map((s) =>
        s.kind === "online" ? { ...s, status: "offline" as const } : s
      );
    }
  }

  if (!cleanSupabaseBase) return defaults;

  try {
    const res = await fetchFn(`${cleanSupabaseBase}/api/v1/servers`, {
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
    const cloudShards: ServerInfo[] = data.servers
      .filter((s) => typeof s.id === "string" && typeof s.name === "string")
      .map((s) => ({
        id: s.id as string,
        name: s.name as string,
        kind: "online" as const,
        authMode: "supabase" as const,
        url: cleanSupabaseBase,
        status: s.status ?? "available",
        ...(typeof s.onlinePlayers === "number" ? { onlinePlayers: s.onlinePlayers } : {}),
        ...(typeof s.capacity === "number" ? { capacity: s.capacity } : {}),
      }));
    return cloudShards.length > 0 ? [...cloudShards, localServer] : defaults;
  } catch {
    // Keep Supabase Cloud Shards available on transient edge probe failure because direct Supabase Auth/PostgREST fallback remains operational.
    return defaults;
  }
}
