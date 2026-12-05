import { RENAME_TICKET_ITEM_ID } from "../config/onboarding";
import { LOCAL_OFFLINE_SERVER_ID } from "../data/servers";
import { SessionStore, type StorageLike } from "../systems/sessionStore";
import {
  toCharacterNameUniqueKey,
  validateCharacterName,
  validateEmail,
  validatePassword,
  validateUsername,
} from "../systems/validators";
import {
  AuthError,
  type AuthApi,
  type AuthSession,
  type CharacterProfile,
  type CreateCharacterPayload,
  type NameCheckResult,
  type ServerInfo,
} from "./authApi";

const LOCAL_AUTH_DB_KEY = "pixtel_local_auth_db_v1";
const PBKDF2_ITERATIONS = 210_000;
const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const BASE_LOCKOUT_MS = 30_000;
const MAX_FAILS_PER_WAVE = 5;

interface StoredLocalAccount {
  id: string;
  kind: "user" | "guest";
  email?: string;
  emailKey?: string;
  username: string;
  usernameKey: string;
  deviceId?: string;
  passwordHashHex?: string;
  saltHex?: string;
  iterations?: number;
  failedAttempts: number;
  lockoutWaves: number;
  lockedUntil: number;
  createdAt: number;
}

interface StoredLocalCharacter extends CharacterProfile {
  serverId: string;
}

interface LocalAuthDb {
  accounts: Record<string, StoredLocalAccount>;
  emailIndex: Record<string, string>;
  usernameIndex: Record<string, string>;
  deviceIndex: Record<string, string>;
  charactersByAccount: Record<string, StoredLocalCharacter>;
  characterNameIndex: Record<string, string>; // key = `${serverId}:${nameUniqueKey}` -> accountId
  idempotency: Record<string, StoredLocalCharacter>;
  refreshTokens: Record<string, { accountId: string; expiresAt: number }>;
}

function emptyDb(): LocalAuthDb {
  return {
    accounts: {},
    emailIndex: {},
    usernameIndex: {},
    deviceIndex: {},
    charactersByAccount: {},
    characterNameIndex: {},
    idempotency: {},
    refreshTokens: {},
  };
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hexStr: string): Uint8Array {
  const out = new Uint8Array(Math.floor(hexStr.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hexStr.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(out);
    return out;
  }
  for (let i = 0; i < length; i++) {
    out[i] = Math.floor(Math.random() * 256);
  }
  return out;
}

function randomTokenHex(bytes = 32): string {
  return toHex(randomBytes(bytes));
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function derivePbkdf2Hash(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new AuthError("NETWORK_ERROR", "WebCrypto không khả dụng trong trình duyệt này.");
  }
  const enc = new TextEncoder().encode(password);
  const baseKey = await subtle.importKey("raw", enc, { name: "PBKDF2" }, false, ["deriveBits"]);
  const saltCopy = new Uint8Array(salt);
  const bits = await subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltCopy.buffer,
      iterations,
    },
    baseKey,
    256
  );
  return new Uint8Array(bits);
}

export interface LocalAuthApiOptions {
  serverId?: string;
  sessionStore: SessionStore;
  storage?: StorageLike;
  clock?: () => number;
  consumeTicket?: (ticketItemId: string) => boolean;
  refundTicket?: (ticketItemId: string) => void;
  serversProvider?: () => Promise<ServerInfo[]> | ServerInfo[];
}

/**
 * Offline / Static-hosting AuthApi implementation backed by WebCrypto PBKDF2-SHA256
 * (device-level protection only; auth records stored strictly separate from game save data).
 */
export class LocalAuthApi implements AuthApi {
  readonly serverId: string;
  readonly kind = "local" as const;

  private readonly sessionStore: SessionStore;
  private readonly storage: StorageLike | null;
  private readonly clock: () => number;
  private readonly serversProvider?: () => Promise<ServerInfo[]> | ServerInfo[];
  private consumeTicketFn?: (ticketItemId: string) => boolean;
  private refundTicketFn?: (ticketItemId: string) => void;
  private memoryDb: string | null = null;
  private mutexTail: Promise<unknown> = Promise.resolve();

  constructor(opts: LocalAuthApiOptions) {
    this.serverId = opts.serverId ?? LOCAL_OFFLINE_SERVER_ID;
    this.sessionStore = opts.sessionStore;
    this.clock = opts.clock ?? (() => Date.now());
    this.consumeTicketFn = opts.consumeTicket;
    this.refundTicketFn = opts.refundTicket;
    this.serversProvider = opts.serversProvider;

    if (opts.storage) {
      this.storage = opts.storage;
    } else if (typeof window !== "undefined") {
      try {
        this.storage = window.localStorage;
      } catch {
        this.storage = null;
      }
    } else {
      this.storage = null;
    }
  }

  setTicketHandlers(
    consumeTicket: (ticketItemId: string) => boolean,
    refundTicket: (ticketItemId: string) => void
  ): void {
    this.consumeTicketFn = consumeTicket;
    this.refundTicketFn = refundTicket;
  }

  private withMutex<T>(task: () => Promise<T> | T): Promise<T> {
    const next = this.mutexTail.then(task, task);
    this.mutexTail = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private readDb(): LocalAuthDb {
    let raw: string | null = null;
    if (this.storage) {
      try {
        raw = this.storage.getItem(LOCAL_AUTH_DB_KEY);
      } catch {
        raw = this.memoryDb;
      }
    } else {
      raw = this.memoryDb;
    }
    if (!raw) return emptyDb();
    try {
      const parsed = JSON.parse(raw) as Partial<LocalAuthDb>;
      return {
        accounts: parsed.accounts ?? {},
        emailIndex: parsed.emailIndex ?? {},
        usernameIndex: parsed.usernameIndex ?? {},
        deviceIndex: parsed.deviceIndex ?? {},
        charactersByAccount: parsed.charactersByAccount ?? {},
        characterNameIndex: parsed.characterNameIndex ?? {},
        idempotency: parsed.idempotency ?? {},
        refreshTokens: parsed.refreshTokens ?? {},
      };
    } catch {
      return emptyDb();
    }
  }

  private writeDb(db: LocalAuthDb): void {
    const serialized = JSON.stringify(db);
    this.memoryDb = serialized;
    if (!this.storage) return;
    try {
      this.storage.setItem(LOCAL_AUTH_DB_KEY, serialized);
    } catch {
      // Keep memoryDb fallback when storage throws quota/security error
    }
  }

  private issueSession(db: LocalAuthDb, acct: StoredLocalAccount): AuthSession {
    const now = this.clock();
    const token = `loc_tok_${randomTokenHex(24)}`;
    const refreshToken = `loc_ref_${randomTokenHex(32)}`;
    db.refreshTokens[refreshToken] = {
      accountId: acct.id,
      expiresAt: now + REFRESH_TOKEN_TTL_MS,
    };
    const session: AuthSession = {
      accountId: acct.id,
      username: acct.username,
      ...(acct.email ? { email: acct.email } : {}),
      token,
      refreshToken,
      expiresAt: now + ACCESS_TOKEN_TTL_MS,
      kind: acct.kind,
      serverId: this.serverId,
    };
    this.writeDb(db);
    this.sessionStore.setSession(session);
    return session;
  }

  async register(email: string, username: string, password: string): Promise<AuthSession> {
    const emailRes = validateEmail(email);
    if (!emailRes.ok) throw new AuthError("INVALID_EMAIL");
    const userRes = validateUsername(username);
    if (!userRes.ok) {
      throw new AuthError(userRes.code === "USERNAME_BANNED" ? "USERNAME_BANNED" : "INVALID_USERNAME");
    }
    const passRes = validatePassword(password);
    if (!passRes.ok) throw new AuthError("WEAK_PASSWORD");

    const salt = randomBytes(16);
    const derived = await derivePbkdf2Hash(password, salt, PBKDF2_ITERATIONS);

    return this.withMutex(() => {
      const db = this.readDb();
      if (db.emailIndex[emailRes.normalized]) {
        throw new AuthError("EMAIL_TAKEN");
      }
      if (db.usernameIndex[userRes.uniqueKey]) {
        throw new AuthError("USERNAME_TAKEN");
      }
      const id = `loc_usr_${randomTokenHex(8)}`;
      const acct: StoredLocalAccount = {
        id,
        kind: "user",
        email: emailRes.normalized,
        emailKey: emailRes.normalized,
        username: userRes.normalized,
        usernameKey: userRes.uniqueKey,
        passwordHashHex: toHex(derived),
        saltHex: toHex(salt),
        iterations: PBKDF2_ITERATIONS,
        failedAttempts: 0,
        lockoutWaves: 0,
        lockedUntil: 0,
        createdAt: this.clock(),
      };
      db.accounts[id] = acct;
      db.emailIndex[emailRes.normalized] = id;
      db.usernameIndex[userRes.uniqueKey] = id;
      return this.issueSession(db, acct);
    });
  }

  async login(identifier: string, password: string): Promise<AuthSession> {
    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      throw new AuthError("INVALID_CREDENTIALS");
    }

    const dbSnapshot = this.readDb();
    const idKey = cleanId.toLowerCase();
    const acctId = cleanId.includes("@")
      ? dbSnapshot.emailIndex[idKey]
      : dbSnapshot.usernameIndex[idKey];
    const acct = acctId ? dbSnapshot.accounts[acctId] : undefined;
    if (!acct || acct.kind !== "user" || !acct.passwordHashHex || !acct.saltHex) {
      throw new AuthError("INVALID_CREDENTIALS");
    }

    const now = this.clock();
    if (acct.lockedUntil > now) {
      const sec = Math.max(1, Math.ceil((acct.lockedUntil - now) / 1000));
      throw new AuthError("ACCOUNT_LOCKED", undefined, { seconds: sec }, sec);
    }

    const candidateHash = await derivePbkdf2Hash(
      password,
      fromHex(acct.saltHex),
      acct.iterations ?? PBKDF2_ITERATIONS
    );
    const storedHash = fromHex(acct.passwordHashHex);
    const valid = constantTimeEqual(candidateHash, storedHash);

    return this.withMutex(() => {
      const db = this.readDb();
      const target = db.accounts[acct.id];
      if (!target) throw new AuthError("INVALID_CREDENTIALS");
      const lockNow = this.clock();
      if (target.lockedUntil > lockNow) {
        const sec = Math.max(1, Math.ceil((target.lockedUntil - lockNow) / 1000));
        throw new AuthError("ACCOUNT_LOCKED", undefined, { seconds: sec }, sec);
      }

      if (!valid) {
        target.failedAttempts += 1;
        if (target.failedAttempts >= MAX_FAILS_PER_WAVE) {
          const durationMs = BASE_LOCKOUT_MS * Math.pow(2, target.lockoutWaves);
          target.lockoutWaves += 1;
          target.failedAttempts = 0;
          target.lockedUntil = lockNow + durationMs;
          this.writeDb(db);
          const sec = Math.ceil(durationMs / 1000);
          throw new AuthError("ACCOUNT_LOCKED", undefined, { seconds: sec }, sec);
        }
        this.writeDb(db);
        throw new AuthError("INVALID_CREDENTIALS");
      }

      target.failedAttempts = 0;
      target.lockoutWaves = 0;
      target.lockedUntil = 0;
      return this.issueSession(db, target);
    });
  }

  async guestLogin(deviceId: string): Promise<AuthSession> {
    const cleanDevice = deviceId.trim() || this.sessionStore.getDeviceId();
    return this.withMutex(() => {
      const db = this.readDb();
      const existingId = db.deviceIndex[cleanDevice];
      let acct = existingId ? db.accounts[existingId] : undefined;
      if (!acct) {
        const id = `loc_gst_${randomTokenHex(8)}`;
        acct = {
          id,
          kind: "guest",
          username: `Guest_${cleanDevice.slice(0, 6)}`,
          usernameKey: `guest_${cleanDevice.toLowerCase()}`,
          deviceId: cleanDevice,
          failedAttempts: 0,
          lockoutWaves: 0,
          lockedUntil: 0,
          createdAt: this.clock(),
        };
        db.accounts[id] = acct;
        db.deviceIndex[cleanDevice] = id;
      }
      return this.issueSession(db, acct);
    });
  }

  async linkEmail(email: string, username: string, password: string): Promise<AuthSession> {
    const curSession = this.sessionStore.getSession();
    if (!curSession) throw new AuthError("UNAUTHORIZED");
    if (curSession.kind !== "guest") throw new AuthError("NOT_GUEST");

    const emailRes = validateEmail(email);
    if (!emailRes.ok) throw new AuthError("INVALID_EMAIL");
    const userRes = validateUsername(username);
    if (!userRes.ok) {
      throw new AuthError(userRes.code === "USERNAME_BANNED" ? "USERNAME_BANNED" : "INVALID_USERNAME");
    }
    const passRes = validatePassword(password);
    if (!passRes.ok) throw new AuthError("WEAK_PASSWORD");

    const salt = randomBytes(16);
    const derived = await derivePbkdf2Hash(password, salt, PBKDF2_ITERATIONS);

    return this.withMutex(() => {
      const db = this.readDb();
      const acct = db.accounts[curSession.accountId];
      if (!acct) throw new AuthError("UNAUTHORIZED");
      if (acct.kind !== "guest") throw new AuthError("NOT_GUEST");
      if (db.emailIndex[emailRes.normalized]) throw new AuthError("EMAIL_TAKEN");
      if (db.usernameIndex[userRes.uniqueKey]) throw new AuthError("USERNAME_TAKEN");

      if (acct.deviceId) {
        delete db.deviceIndex[acct.deviceId];
      }
      acct.kind = "user";
      acct.email = emailRes.normalized;
      acct.emailKey = emailRes.normalized;
      acct.username = userRes.normalized;
      acct.usernameKey = userRes.uniqueKey;
      acct.passwordHashHex = toHex(derived);
      acct.saltHex = toHex(salt);
      acct.iterations = PBKDF2_ITERATIONS;
      db.emailIndex[emailRes.normalized] = acct.id;
      db.usernameIndex[userRes.uniqueKey] = acct.id;

      return this.issueSession(db, acct);
    });
  }

  async logout(): Promise<void> {
    const cur = this.sessionStore.getSession();
    if (cur?.refreshToken) {
      await this.withMutex(() => {
        const db = this.readDb();
        delete db.refreshTokens[cur.refreshToken];
        this.writeDb(db);
      });
    }
    this.sessionStore.clearSession(true);
  }

  async refresh(): Promise<AuthSession> {
    const cur = this.sessionStore.getSession();
    if (!cur?.refreshToken) throw new AuthError("SESSION_EXPIRED");

    return this.withMutex(() => {
      const db = this.readDb();
      const rec = db.refreshTokens[cur.refreshToken];
      if (!rec || rec.expiresAt <= this.clock()) {
        delete db.refreshTokens[cur.refreshToken];
        this.writeDb(db);
        throw new AuthError("SESSION_EXPIRED");
      }
      const acct = db.accounts[rec.accountId];
      if (!acct) {
        throw new AuthError("SESSION_EXPIRED");
      }
      delete db.refreshTokens[cur.refreshToken];
      return this.issueSession(db, acct);
    });
  }

  async checkName(name: string, signal?: AbortSignal): Promise<NameCheckResult> {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    const res = validateCharacterName(name);
    if (!res.ok) {
      return { ok: false, reason: res.code };
    }
    const db = this.readDb();
    const takenKey = `${this.serverId}:${res.uniqueKey}`;
    if (db.characterNameIndex[takenKey]) {
      return { ok: false, reason: "TAKEN" };
    }
    return { ok: true };
  }

  async getCharacter(): Promise<CharacterProfile | null> {
    const cur = this.sessionStore.getSession();
    if (!cur) return null;
    const db = this.readDb();
    const char = db.charactersByAccount[cur.accountId];
    return char && char.serverId === this.serverId ? { ...char } : null;
  }

  async createCharacter(payload: CreateCharacterPayload): Promise<CharacterProfile> {
    const cur = this.sessionStore.getSession();
    if (!cur) throw new AuthError("UNAUTHORIZED");
    const nameRes = validateCharacterName(payload.name);
    if (!nameRes.ok) {
      throw new AuthError("INVALID_NAME");
    }

    return this.withMutex(() => {
      const db = this.readDb();
      if (!db.accounts[cur.accountId]) throw new AuthError("UNAUTHORIZED");

      if (payload.idempotencyKey && db.idempotency[payload.idempotencyKey]) {
        return { ...db.idempotency[payload.idempotencyKey] };
      }

      const existingChar = db.charactersByAccount[cur.accountId];
      if (existingChar) {
        throw new AuthError("CHARACTER_EXISTS");
      }

      const uniqueIndexKey = `${this.serverId}:${nameRes.uniqueKey}`;
      if (db.characterNameIndex[uniqueIndexKey]) {
        throw new AuthError("NAME_TAKEN");
      }

      const now = this.clock();
      const created: StoredLocalCharacter = {
        accountId: cur.accountId,
        serverId: this.serverId,
        name: nameRes.normalized,
        nameUniqueKey: nameRes.uniqueKey,
        nameLocked: true,
        nameChangeCount: 0,
        classId: payload.classId,
        appearance: { gender: payload.gender },
        createdAt: now,
        updatedAt: now,
      };
      db.charactersByAccount[cur.accountId] = created;
      db.characterNameIndex[uniqueIndexKey] = cur.accountId;
      if (payload.idempotencyKey) {
        db.idempotency[payload.idempotencyKey] = created;
      }
      this.writeDb(db);
      return { ...created };
    });
  }

  async renameCharacter(newName: string, ticketItemId: string): Promise<CharacterProfile> {
    const cur = this.sessionStore.getSession();
    if (!cur) throw new AuthError("UNAUTHORIZED");
    if (ticketItemId !== RENAME_TICKET_ITEM_ID) {
      throw new AuthError("MISSING_RENAME_TICKET");
    }
    const nameRes = validateCharacterName(newName);
    if (!nameRes.ok) {
      throw new AuthError("INVALID_NAME");
    }

    return this.withMutex(() => {
      const db = this.readDb();
      const existing = db.charactersByAccount[cur.accountId];
      if (!existing) throw new AuthError("UNAUTHORIZED");

      const nextIndexKey = `${this.serverId}:${nameRes.uniqueKey}`;
      const holder = db.characterNameIndex[nextIndexKey];
      if (holder && holder !== cur.accountId) {
        throw new AuthError("NAME_TAKEN");
      }
      if (holder === cur.accountId && existing.name === nameRes.normalized) {
        throw new AuthError("NAME_TAKEN");
      }

      if (!this.consumeTicketFn || !this.consumeTicketFn(ticketItemId)) {
        throw new AuthError("MISSING_RENAME_TICKET");
      }

      try {
        const oldIndexKey = `${this.serverId}:${toCharacterNameUniqueKey(existing.name)}`;
        delete db.characterNameIndex[oldIndexKey];
        existing.name = nameRes.normalized;
        existing.nameUniqueKey = nameRes.uniqueKey;
        existing.nameLocked = true;
        existing.nameChangeCount += 1;
        existing.updatedAt = this.clock();
        db.characterNameIndex[nextIndexKey] = cur.accountId;
        this.writeDb(db);
        return { ...existing };
      } catch (err) {
        this.refundTicketFn?.(ticketItemId);
        throw err;
      }
    });
  }

  async getServers(): Promise<ServerInfo[]> {
    if (this.serversProvider) {
      return this.serversProvider();
    }
    return [
      {
        id: LOCAL_OFFLINE_SERVER_ID,
        name: "Máy chủ Cục bộ (Offline)",
        kind: "local",
        status: "available",
      },
    ];
  }
}
