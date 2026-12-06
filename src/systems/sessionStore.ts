import type { AuthSession, ServerInfo } from "../net/authApi";
import { LOCAL_OFFLINE_SERVER_ID, getDefaultServers } from "../data/servers";
import { VI } from "../i18n/vi";

const SESSION_STORAGE_KEY = "pixtel_onboarding_session_v1";
const DEVICE_ID_STORAGE_KEY = "pixtel_device_uuid_v1";
const SERVER_STORAGE_KEY = "pixtel_selected_server_v1";
const SERVER_EXPLICIT_KEY = "pixtel_selected_server_explicit_v1";
const PENDING_ROOM_KEY = "pixtel_pending_coop_room_v1";
const AUTH_SYNC_CHANNEL = "pixtel_auth_sync_v1";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

export function generateDeviceUuid(): string {
  if (typeof globalThis !== "undefined" && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export interface SessionStoreOptions {
  localStore?: StorageLike;
  sessionStore?: StorageLike;
  clock?: () => number;
  enableCrossTabSync?: boolean;
  refreshHandler?: () => Promise<AuthSession | null>;
  defaultServers?: readonly ServerInfo[];
}

export class SessionStore {
  private readonly primaryStore: StorageLike;
  private readonly tabStore: StorageLike;
  private readonly fallbackStore = new MemoryStorage();
  private readonly clock: () => number;
  private readonly defaultServers: readonly ServerInfo[];
  private storageFailed = false;
  private cachedSession: AuthSession | null = null;
  private cachedDeviceId = "";
  private cachedServerId = LOCAL_OFFLINE_SERVER_ID;
  private cachedPendingRoom = "";
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  private refreshHandler?: () => Promise<AuthSession | null>;
  private channel: BroadcastChannel | null = null;
  private storageListener: ((e: StorageEvent) => void) | null = null;
  private changeListeners = new Set<(session: AuthSession | null) => void>();
  private externalLogoutListeners = new Set<() => void>();
  private storageWarningListeners = new Set<(message: string) => void>();

  constructor(opts: SessionStoreOptions = {}) {
    this.clock = opts.clock ?? (() => Date.now());
    this.defaultServers = opts.defaultServers ?? getDefaultServers();
    this.refreshHandler = opts.refreshHandler;

    let ls: StorageLike | null = opts.localStore ?? null;
    if (!ls && typeof window !== "undefined") {
      try {
        ls = window.localStorage;
      } catch {
        ls = null;
      }
    }
    this.primaryStore = ls ?? this.fallbackStore;

    let ss: StorageLike | null = opts.sessionStore ?? null;
    if (!ss && typeof window !== "undefined") {
      try {
        ss = window.sessionStorage;
      } catch {
        ss = null;
      }
    }
    this.tabStore = ss ?? this.fallbackStore;

    if (ls === null) {
      this.storageFailed = true;
    }

    this.cachedSession = this.readSessionFromStorage();
    this.cachedServerId = this.readSelectedServerFromStorage();
    this.cachedDeviceId = this.readOrCreateDeviceId();
    this.cachedPendingRoom = this.readPendingRoomFromStorage();

    if (opts.enableCrossTabSync !== false && typeof window !== "undefined") {
      this.bindCrossTabSync();
    }
    this.scheduleRefresh();
  }

  get isMemoryFallback(): boolean {
    return this.storageFailed;
  }

  onChange(listener: (session: AuthSession | null) => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  onExternalLogout(listener: () => void): () => void {
    this.externalLogoutListeners.add(listener);
    return () => this.externalLogoutListeners.delete(listener);
  }

  onStorageWarning(listener: (message: string) => void): () => void {
    this.storageWarningListeners.add(listener);
    if (this.storageFailed) {
      listener(VI.login.storageMemoryWarning);
    }
    return () => this.storageWarningListeners.delete(listener);
  }

  setRefreshHandler(handler: () => Promise<AuthSession | null>): void {
    this.refreshHandler = handler;
    this.scheduleRefresh();
  }

  private safeGet(store: StorageLike, key: string): string | null {
    try {
      const val = store.getItem(key);
      if (val !== null) return val;
    } catch {
      this.markStorageFailed();
    }
    return this.fallbackStore.getItem(key);
  }

  private safeSet(store: StorageLike, key: string, value: string): void {
    this.fallbackStore.setItem(key, value);
    try {
      store.setItem(key, value);
    } catch {
      this.markStorageFailed();
    }
  }

  private safeRemove(store: StorageLike, key: string): void {
    this.fallbackStore.removeItem(key);
    try {
      store.removeItem(key);
    } catch {
      // ignore removal failure
    }
  }

  private markStorageFailed(): void {
    if (!this.storageFailed) {
      this.storageFailed = true;
      for (const listener of this.storageWarningListeners) {
        listener(VI.login.storageMemoryWarning);
      }
    }
  }

  private readSessionFromStorage(): AuthSession | null {
    const raw = this.safeGet(this.primaryStore, SESSION_STORAGE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<AuthSession>;
      if (
        typeof parsed.accountId === "string" &&
        typeof parsed.username === "string" &&
        typeof parsed.token === "string" &&
        typeof parsed.refreshToken === "string" &&
        typeof parsed.expiresAt === "number" &&
        (parsed.kind === "user" || parsed.kind === "guest")
      ) {
        return {
          accountId: parsed.accountId,
          username: parsed.username,
          ...(typeof parsed.email === "string" ? { email: parsed.email } : {}),
          token: parsed.token,
          refreshToken: parsed.refreshToken,
          expiresAt: parsed.expiresAt,
          kind: parsed.kind,
          serverId: typeof parsed.serverId === "string" ? parsed.serverId : LOCAL_OFFLINE_SERVER_ID,
        };
      }
    } catch {
      // Ignore corrupt session payload
    }
    return null;
  }

  private readSelectedServerFromStorage(): string {
    const defaultOnline = this.defaultServers.find((s) => s.kind === "online");
    const fallbackId = this.defaultServers[0]?.id ?? LOCAL_OFFLINE_SERVER_ID;
    const raw = this.safeGet(this.primaryStore, SERVER_STORAGE_KEY)?.trim() ?? "";
    const explicit = this.safeGet(this.primaryStore, SERVER_EXPLICIT_KEY) === "1";

    if (!raw) {
      return fallbackId;
    }

    if (raw === LOCAL_OFFLINE_SERVER_ID && !explicit && defaultOnline) {
      const hasActiveLocalSession = Boolean(
        this.cachedSession &&
          this.cachedSession.token.startsWith("loc_") &&
          this.cachedSession.expiresAt > this.clock()
      );
      if (!hasActiveLocalSession) {
        this.safeSet(this.primaryStore, SERVER_STORAGE_KEY, defaultOnline.id);
        return defaultOnline.id;
      }
    }

    return raw;
  }

  private readOrCreateDeviceId(): string {
    const existing = this.safeGet(this.primaryStore, DEVICE_ID_STORAGE_KEY);
    if (existing && /^[A-Za-z0-9-]{8,64}$/.test(existing)) {
      return existing;
    }
    const fresh = generateDeviceUuid();
    this.safeSet(this.primaryStore, DEVICE_ID_STORAGE_KEY, fresh);
    return fresh;
  }

  private readPendingRoomFromStorage(): string {
    return this.safeGet(this.tabStore, PENDING_ROOM_KEY) ?? "";
  }

  getDeviceId(): string {
    if (!this.cachedDeviceId) {
      this.cachedDeviceId = this.readOrCreateDeviceId();
    }
    return this.cachedDeviceId;
  }

  getSelectedServerId(): string {
    return this.cachedServerId || this.defaultServers[0]?.id || LOCAL_OFFLINE_SERVER_ID;
  }

  setSelectedServerId(serverId: string, opts?: { explicit?: boolean }): void {
    const next = serverId.trim() || this.defaultServers[0]?.id || LOCAL_OFFLINE_SERVER_ID;
    this.cachedServerId = next;
    this.safeSet(this.primaryStore, SERVER_STORAGE_KEY, next);
    if (opts?.explicit !== false) {
      this.safeSet(this.primaryStore, SERVER_EXPLICIT_KEY, "1");
    }
  }

  setPendingRoomInvite(code: string): void {
    const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    this.cachedPendingRoom = clean;
    if (clean) {
      this.safeSet(this.tabStore, PENDING_ROOM_KEY, clean);
    } else {
      this.safeRemove(this.tabStore, PENDING_ROOM_KEY);
    }
  }

  peekPendingRoomInvite(): string {
    return this.cachedPendingRoom;
  }

  consumePendingRoomInvite(): string {
    const current = this.cachedPendingRoom;
    this.setPendingRoomInvite("");
    return current;
  }

  getSession(): AuthSession | null {
    return this.cachedSession;
  }

  getSessionStatus(nowMs = this.clock()): "none" | "valid" | "expired" {
    const s = this.cachedSession;
    if (!s) return "none";
    return s.expiresAt > nowMs ? "valid" : "expired";
  }

  setSession(session: AuthSession): void {
    this.cachedSession = { ...session };
    this.safeSet(this.primaryStore, SESSION_STORAGE_KEY, JSON.stringify(this.cachedSession));
    this.broadcast({ type: "session_updated", accountId: session.accountId });
    this.scheduleRefresh();
    for (const listener of this.changeListeners) {
      listener(this.cachedSession);
    }
  }

  clearSession(broadcastLogout = true): void {
    this.clearRefreshTimer();
    this.cachedSession = null;
    this.safeRemove(this.primaryStore, SESSION_STORAGE_KEY);
    if (broadcastLogout) {
      this.broadcast({ type: "logout" });
    }
    for (const listener of this.changeListeners) {
      listener(null);
    }
  }

  private clearRefreshTimer(): void {
    if (this.refreshTimer !== null) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  private scheduleRefresh(): void {
    this.clearRefreshTimer();
    const s = this.cachedSession;
    if (!s || !this.refreshHandler) return;
    const msUntilRefresh = Math.max(5_000, s.expiresAt - this.clock() - 60_000);
    if (msUntilRefresh > 2_147_000_000) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      void this.refreshHandler?.().catch(() => {
        // Explicit error handling occurs when user initiates play/action
      });
    }, msUntilRefresh);
  }

  private broadcast(payload: { type: "logout" | "session_updated"; accountId?: string }): void {
    try {
      this.channel?.postMessage(payload);
    } catch {
      // Ignore closed channel
    }
  }

  private bindCrossTabSync(): void {
    if (typeof BroadcastChannel !== "undefined") {
      try {
        this.channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
        this.channel.onmessage = (ev: MessageEvent<{ type?: string }>) => {
          if (ev.data?.type === "logout" && this.cachedSession) {
            this.clearSession(false);
            for (const fn of this.externalLogoutListeners) fn();
          } else if (ev.data?.type === "session_updated") {
            const fresh = this.readSessionFromStorage();
            if (fresh) {
              this.cachedSession = fresh;
              this.scheduleRefresh();
              for (const listener of this.changeListeners) listener(fresh);
            }
          }
        };
      } catch {
        this.channel = null;
      }
    }

    this.storageListener = (ev: StorageEvent) => {
      if (ev.key !== SESSION_STORAGE_KEY) return;
      if (ev.newValue === null) {
        if (this.cachedSession) {
          this.clearSession(false);
          for (const fn of this.externalLogoutListeners) fn();
        }
      } else {
        const fresh = this.readSessionFromStorage();
        this.cachedSession = fresh;
        this.scheduleRefresh();
        for (const listener of this.changeListeners) listener(fresh);
      }
    };
    window.addEventListener("storage", this.storageListener);
  }

  dispose(): void {
    this.clearRefreshTimer();
    try {
      this.channel?.close();
    } catch {
      // ignore
    }
    this.channel = null;
    if (this.storageListener && typeof window !== "undefined") {
      window.removeEventListener("storage", this.storageListener);
      this.storageListener = null;
    }
    this.changeListeners.clear();
    this.externalLogoutListeners.clear();
    this.storageWarningListeners.clear();
  }
}
