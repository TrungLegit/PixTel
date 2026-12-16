import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type http from "node:http";
import { RENAME_TICKET_ITEM_ID, RENAME_TICKET_PRICE } from "../src/config/onboarding";
import type { ClassId } from "../src/data/types";
import type { HeroGender } from "../src/data/nameBank";
import { VI } from "../src/i18n/vi";
import {
  formatAuthErrorMessage,
  type AuthErrorCode,
  type AuthSession,
  type CharacterProfile,
  type CreateCharacterPayload,
  type NameCheckResult,
} from "../src/net/authApi";
import {
  toCharacterNameUniqueKey,
  validateCharacterName,
  validateEmail,
  validatePassword,
  validateUsername,
} from "../src/systems/validators";

const SCRYPT_PARAMS = { N: 16_384, r: 8, p: 1 } as const;
const SCRYPT_KEYLEN = 64;
const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const BASE_LOCKOUT_MS = 30_000;
const MAX_FAILS_PER_WAVE = 5;
const VALID_CLASSES = new Set<ClassId>(["prism_knight", "chroma_mage", "bit_rogue", "pixel_tinker", "chroma_ranger"]);
const VALID_GENDERS = new Set<HeroGender>(["male", "female"]);
const DEFAULT_SERVER_ID = "online_primary";

export class OnboardingServerError extends Error {
  readonly status: number;
  readonly code: AuthErrorCode;
  readonly vars?: Record<string, string | number>;
  readonly retryAfterSec?: number;

  constructor(
    status: number,
    code: AuthErrorCode,
    vars?: Record<string, string | number>,
    retryAfterSec?: number
  ) {
    super(formatAuthErrorMessage(code, vars));
    this.name = "OnboardingServerError";
    this.status = status;
    this.code = code;
    this.vars = vars;
    this.retryAfterSec = retryAfterSec;
  }
}

interface StoredServerAccount {
  id: string;
  kind: "user" | "guest";
  email?: string;
  emailKey?: string;
  username: string;
  usernameKey: string;
  deviceId?: string;
  passwordHashHex?: string;
  saltHex?: string;
  failedAttempts: number;
  lockoutWaves: number;
  lockedUntil: number;
  createdAt: number;
}

interface StoredAccessToken {
  accountId: string;
  familyId: string;
  serverId: string;
  expiresAt: number;
}

interface StoredRefreshToken {
  accountId: string;
  familyId: string;
  serverId: string;
  expiresAt: number;
  used: boolean;
}

interface StoredServerSaveMeta {
  gold: number;
  updatedAt: number;
}

interface PersistedAuthState {
  accounts: Record<string, StoredServerAccount>;
  emailIndex: Record<string, string>;
  usernameIndex: Record<string, string>;
  deviceIndex: Record<string, string>;
  characters: Record<string, CharacterProfile>; // `${serverId}:${accountId}`
  characterNames: Record<string, string>; // `${serverId}:${nameUniqueKey}` -> accountId
  idempotency: Record<string, CharacterProfile>; // `${accountId}:${serverId}:${key}`
  accessTokens: Record<string, StoredAccessToken>; // sha256(token)
  refreshTokens: Record<string, StoredRefreshToken>; // sha256(refreshToken)
  renameTickets: Record<string, number>; // `${serverId}:${accountId}` -> count
  saveMeta: Record<string, StoredServerSaveMeta>; // `${serverId}:${accountId}`
}

function emptyState(): PersistedAuthState {
  return {
    accounts: {},
    emailIndex: {},
    usernameIndex: {},
    deviceIndex: {},
    characters: {},
    characterNames: {},
    idempotency: {},
    accessTokens: {},
    refreshTokens: {},
    renameTickets: {},
    saveMeta: {},
  };
}

function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

function randomTokenHex(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

class FixedWindowLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxHits: number;
  private readonly windowMs: number;

  constructor(maxHits: number, windowMs: number) {
    this.maxHits = maxHits;
    this.windowMs = windowMs;
  }

  consume(key: string, nowMs: number): { allowed: boolean; retryAfterSec: number } {
    const cutoff = nowMs - this.windowMs;
    const list = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (list.length >= this.maxHits) {
      const oldest = list[0] ?? nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.hits.set(key, list);
      return { allowed: false, retryAfterSec };
    }
    list.push(nowMs);
    this.hits.set(key, list);
    return { allowed: true, retryAfterSec: 0 };
  }
}

export interface OnboardingAuthServiceOptions {
  storagePath?: string;
  memoryOnly?: boolean;
  clock?: () => number;
  enableRateLimit?: boolean;
}

export class OnboardingAuthService {
  private readonly storagePath: string | null;
  private readonly clock: () => number;
  private readonly authLimiter: FixedWindowLimiter | null;
  private readonly checkNameLimiter: FixedWindowLimiter | null;
  private state: PersistedAuthState;
  private mutexChain: Promise<unknown> = Promise.resolve();

  constructor(opts: OnboardingAuthServiceOptions = {}) {
    this.clock = opts.clock ?? (() => Date.now());
    this.storagePath = opts.memoryOnly
      ? null
      : (opts.storagePath ?? path.resolve(process.cwd(), ".data", "onboarding-auth.json"));
    const limitEnabled = opts.enableRateLimit !== false;
    this.authLimiter = limitEnabled ? new FixedWindowLimiter(35, 60_000) : null;
    this.checkNameLimiter = limitEnabled ? new FixedWindowLimiter(90, 60_000) : null;
    this.state = this.loadInitialState();
  }

  private loadInitialState(): PersistedAuthState {
    if (!this.storagePath || !fs.existsSync(this.storagePath)) {
      return emptyState();
    }
    try {
      const raw = fs.readFileSync(this.storagePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<PersistedAuthState> | null;
      if (!parsed || typeof parsed !== "object") return emptyState();
      return {
        accounts: parsed.accounts ?? {},
        emailIndex: parsed.emailIndex ?? {},
        usernameIndex: parsed.usernameIndex ?? {},
        deviceIndex: parsed.deviceIndex ?? {},
        characters: parsed.characters ?? {},
        characterNames: parsed.characterNames ?? {},
        idempotency: parsed.idempotency ?? {},
        accessTokens: parsed.accessTokens ?? {},
        refreshTokens: parsed.refreshTokens ?? {},
        renameTickets: parsed.renameTickets ?? {},
        saveMeta: parsed.saveMeta ?? {},
      };
    } catch {
      const backupPath = `${this.storagePath}.corrupt-${Date.now()}`;
      try {
        fs.renameSync(this.storagePath, backupPath);
      } catch {
        // Ignore rename failure
      }
      return emptyState();
    }
  }

  private persist(): void {
    if (!this.storagePath) return;
    const dir = path.dirname(this.storagePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.storagePath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), "utf8");
    fs.renameSync(tmpPath, this.storagePath);
  }

  private withMutex<T>(task: () => Promise<T> | T): Promise<T> {
    const run = this.mutexChain.then(task, task);
    this.mutexChain = run.catch(() => undefined);
    return run;
  }

  private assertAuthRateLimit(ip: string): void {
    if (!this.authLimiter) return;
    const res = this.authLimiter.consume(ip, this.clock());
    if (!res.allowed) {
      throw new OnboardingServerError(429, "RATE_LIMITED", undefined, res.retryAfterSec);
    }
  }

  private assertNameRateLimit(ip: string): void {
    if (!this.checkNameLimiter) return;
    const res = this.checkNameLimiter.consume(ip, this.clock());
    if (!res.allowed) {
      throw new OnboardingServerError(429, "RATE_LIMITED", undefined, res.retryAfterSec);
    }
  }

  private pruneExpiredTokens(now: number): void {
    for (const [digest, tok] of Object.entries(this.state.accessTokens)) {
      if (tok.expiresAt <= now) delete this.state.accessTokens[digest];
    }
    for (const [digest, rt] of Object.entries(this.state.refreshTokens)) {
      if (rt.expiresAt <= now) delete this.state.refreshTokens[digest];
    }
  }

  private revokeFamily(familyId: string): void {
    for (const [digest, tok] of Object.entries(this.state.accessTokens)) {
      if (tok.familyId === familyId) delete this.state.accessTokens[digest];
    }
    for (const [digest, rt] of Object.entries(this.state.refreshTokens)) {
      if (rt.familyId === familyId) delete this.state.refreshTokens[digest];
    }
  }

  private issueSession(acct: StoredServerAccount, serverId: string, existingFamilyId?: string): AuthSession {
    const now = this.clock();
    this.pruneExpiredTokens(now);
    const familyId = existingFamilyId ?? `fam_${randomTokenHex(12)}`;
    const accessToken = randomTokenHex(32);
    const refreshToken = randomTokenHex(32);
    const expiresAt = now + ACCESS_TOKEN_TTL_MS;

    this.state.accessTokens[sha256Hex(accessToken)] = {
      accountId: acct.id,
      familyId,
      serverId,
      expiresAt,
    };
    this.state.refreshTokens[sha256Hex(refreshToken)] = {
      accountId: acct.id,
      familyId,
      serverId,
      expiresAt: now + REFRESH_TOKEN_TTL_MS,
      used: false,
    };
    this.persist();

    return {
      accountId: acct.id,
      username: acct.username,
      ...(acct.email ? { email: acct.email } : {}),
      token: accessToken,
      refreshToken,
      expiresAt,
      kind: acct.kind,
      serverId,
    };
  }

  verifyAccessToken(
    token: string | null
  ): { accountId: string; username: string; kind: "user" | "guest" } | null {
    if (!token) return null;
    const digest = sha256Hex(token);
    const rec = this.state.accessTokens[digest];
    if (!rec) return null;
    if (rec.expiresAt <= this.clock()) {
      delete this.state.accessTokens[digest];
      this.persist();
      return null;
    }
    const acct = this.state.accounts[rec.accountId];
    if (!acct) return null;
    return {
      accountId: acct.id,
      username: acct.username,
      kind: acct.kind,
    };
  }

  private authenticateAccessToken(token: string | null): StoredAccessToken {
    if (!token) {
      throw new OnboardingServerError(401, "UNAUTHORIZED");
    }
    const digest = sha256Hex(token);
    const rec = this.state.accessTokens[digest];
    if (!rec) {
      throw new OnboardingServerError(401, "UNAUTHORIZED");
    }
    if (rec.expiresAt <= this.clock()) {
      delete this.state.accessTokens[digest];
      this.persist();
      throw new OnboardingServerError(401, "SESSION_EXPIRED");
    }
    return rec;
  }

  async register(
    ip: string,
    email: string,
    username: string,
    password: string,
    serverId = DEFAULT_SERVER_ID
  ): Promise<AuthSession> {
    this.assertAuthRateLimit(ip);
    const emailRes = validateEmail(email);
    if (!emailRes.ok) throw new OnboardingServerError(400, "INVALID_EMAIL");

    const userRes = validateUsername(username);
    if (!userRes.ok) {
      throw new OnboardingServerError(400, userRes.code === "USERNAME_BANNED" ? "USERNAME_BANNED" : "INVALID_USERNAME");
    }

    const passRes = validatePassword(password);
    if (!passRes.ok) throw new OnboardingServerError(400, "WEAK_PASSWORD");

    const salt = crypto.randomBytes(16);
    const derived = await scryptAsync(password, salt);

    return this.withMutex(() => {
      if (this.state.emailIndex[emailRes.normalized]) {
        throw new OnboardingServerError(409, "EMAIL_TAKEN");
      }
      if (this.state.usernameIndex[userRes.uniqueKey]) {
        throw new OnboardingServerError(409, "USERNAME_TAKEN");
      }
      const now = this.clock();
      const accountId = `acc_${crypto.randomUUID()}`;
      const acct: StoredServerAccount = {
        id: accountId,
        kind: "user",
        email: emailRes.normalized,
        emailKey: emailRes.normalized,
        username: userRes.normalized,
        usernameKey: userRes.uniqueKey,
        passwordHashHex: derived.toString("hex"),
        saltHex: salt.toString("hex"),
        failedAttempts: 0,
        lockoutWaves: 0,
        lockedUntil: 0,
        createdAt: now,
      };
      this.state.accounts[accountId] = acct;
      this.state.emailIndex[emailRes.normalized] = accountId;
      this.state.usernameIndex[userRes.uniqueKey] = accountId;
      return this.issueSession(acct, serverId);
    });
  }

  async login(
    ip: string,
    identifier: string,
    password: string,
    serverId = DEFAULT_SERVER_ID
  ): Promise<AuthSession> {
    this.assertAuthRateLimit(ip);
    const idTrimmed = typeof identifier === "string" ? identifier.trim() : "";
    if (!idTrimmed || typeof password !== "string" || !password) {
      throw new OnboardingServerError(401, "INVALID_CREDENTIALS");
    }
    const idLower = idTrimmed.toLowerCase();
    const acctId = this.state.emailIndex[idLower] ?? this.state.usernameIndex[idLower];
    const acctPre = acctId ? this.state.accounts[acctId] : undefined;

    if (!acctPre || !acctPre.passwordHashHex || !acctPre.saltHex) {
      // Constant-work dummy scrypt to prevent timing enumeration
      await scryptAsync(password, crypto.randomBytes(16));
      throw new OnboardingServerError(401, "INVALID_CREDENTIALS");
    }

    const nowPre = this.clock();
    if (acctPre.lockedUntil > nowPre) {
      const remSec = Math.max(1, Math.ceil((acctPre.lockedUntil - nowPre) / 1000));
      throw new OnboardingServerError(429, "ACCOUNT_LOCKED", { seconds: remSec }, remSec);
    }

    const salt = Buffer.from(acctPre.saltHex, "hex");
    const derived = await scryptAsync(password, salt);
    const expected = Buffer.from(acctPre.passwordHashHex, "hex");
    const match = expected.length === derived.length && crypto.timingSafeEqual(expected, derived);

    return this.withMutex(() => {
      const acct = this.state.accounts[acctPre.id];
      if (!acct) throw new OnboardingServerError(401, "INVALID_CREDENTIALS");

      const now = this.clock();
      if (acct.lockedUntil > now) {
        const remSec = Math.max(1, Math.ceil((acct.lockedUntil - now) / 1000));
        throw new OnboardingServerError(429, "ACCOUNT_LOCKED", { seconds: remSec }, remSec);
      }

      if (!match) {
        acct.failedAttempts += 1;
        if (acct.failedAttempts >= MAX_FAILS_PER_WAVE) {
          const duration = BASE_LOCKOUT_MS * Math.pow(2, Math.min(6, acct.lockoutWaves));
          acct.lockedUntil = now + duration;
          acct.failedAttempts = 0;
          acct.lockoutWaves += 1;
          this.persist();
          const sec = Math.max(1, Math.ceil(duration / 1000));
          throw new OnboardingServerError(429, "ACCOUNT_LOCKED", { seconds: sec }, sec);
        }
        this.persist();
        throw new OnboardingServerError(401, "INVALID_CREDENTIALS");
      }

      acct.failedAttempts = 0;
      acct.lockoutWaves = 0;
      acct.lockedUntil = 0;
      return this.issueSession(acct, serverId);
    });
  }

  async guestLogin(ip: string, deviceId: string, serverId = DEFAULT_SERVER_ID): Promise<AuthSession> {
    this.assertAuthRateLimit(ip);
    const cleanDevice = typeof deviceId === "string" ? deviceId.trim().slice(0, 128) : "";
    if (!cleanDevice || cleanDevice.length < 4) {
      throw new OnboardingServerError(400, "UNAUTHORIZED");
    }

    return this.withMutex(() => {
      const existingId = this.state.deviceIndex[cleanDevice];
      let acct = existingId ? this.state.accounts[existingId] : undefined;
      if (!acct) {
        const accountId = `guest_${crypto.randomUUID()}`;
        const tag = cleanDevice.replace(/[^A-Za-z0-9]/g, "").slice(-4).toUpperCase() || "0001";
        acct = {
          id: accountId,
          kind: "guest",
          username: `Khach_${tag}`,
          usernameKey: `guest_${accountId.toLowerCase()}`,
          deviceId: cleanDevice,
          failedAttempts: 0,
          lockoutWaves: 0,
          lockedUntil: 0,
          createdAt: this.clock(),
        };
        this.state.accounts[accountId] = acct;
        this.state.deviceIndex[cleanDevice] = accountId;
      }
      return this.issueSession(acct, serverId);
    });
  }

  async linkEmail(
    ip: string,
    accessToken: string | null,
    email: string,
    username: string,
    password: string
  ): Promise<AuthSession> {
    this.assertAuthRateLimit(ip);
    const emailRes = validateEmail(email);
    if (!emailRes.ok) throw new OnboardingServerError(400, "INVALID_EMAIL");
    const userRes = validateUsername(username);
    if (!userRes.ok) {
      throw new OnboardingServerError(400, userRes.code === "USERNAME_BANNED" ? "USERNAME_BANNED" : "INVALID_USERNAME");
    }
    const passRes = validatePassword(password);
    if (!passRes.ok) throw new OnboardingServerError(400, "WEAK_PASSWORD");

    const tok = this.authenticateAccessToken(accessToken);
    const salt = crypto.randomBytes(16);
    const derived = await scryptAsync(password, salt);

    return this.withMutex(() => {
      const acct = this.state.accounts[tok.accountId];
      if (!acct) throw new OnboardingServerError(401, "UNAUTHORIZED");
      if (acct.kind !== "guest") throw new OnboardingServerError(400, "NOT_GUEST");
      if (this.state.emailIndex[emailRes.normalized]) {
        throw new OnboardingServerError(409, "EMAIL_TAKEN");
      }
      if (this.state.usernameIndex[userRes.uniqueKey]) {
        throw new OnboardingServerError(409, "USERNAME_TAKEN");
      }

      if (acct.deviceId) {
        delete this.state.deviceIndex[acct.deviceId];
      }
      acct.kind = "user";
      acct.email = emailRes.normalized;
      acct.emailKey = emailRes.normalized;
      acct.username = userRes.normalized;
      acct.usernameKey = userRes.uniqueKey;
      acct.passwordHashHex = derived.toString("hex");
      acct.saltHex = salt.toString("hex");
      this.state.emailIndex[emailRes.normalized] = acct.id;
      this.state.usernameIndex[userRes.uniqueKey] = acct.id;

      this.revokeFamily(tok.familyId);
      return this.issueSession(acct, tok.serverId);
    });
  }

  async refresh(ip: string, refreshToken: string, serverId?: string): Promise<AuthSession> {
    this.assertAuthRateLimit(ip);
    if (!refreshToken || typeof refreshToken !== "string") {
      throw new OnboardingServerError(401, "SESSION_EXPIRED");
    }
    const digest = sha256Hex(refreshToken);

    return this.withMutex(() => {
      const rec = this.state.refreshTokens[digest];
      if (!rec) {
        throw new OnboardingServerError(401, "SESSION_EXPIRED");
      }
      const now = this.clock();
      if (rec.used) {
        // Refresh-token reuse detected: revoke entire family immediately
        this.revokeFamily(rec.familyId);
        this.persist();
        throw new OnboardingServerError(401, "SESSION_EXPIRED");
      }
      if (rec.expiresAt <= now) {
        delete this.state.refreshTokens[digest];
        this.persist();
        throw new OnboardingServerError(401, "SESSION_EXPIRED");
      }
      const acct = this.state.accounts[rec.accountId];
      if (!acct) {
        throw new OnboardingServerError(401, "SESSION_EXPIRED");
      }
      rec.used = true;
      return this.issueSession(acct, serverId || rec.serverId, rec.familyId);
    });
  }

  async logout(accessToken: string | null, refreshToken?: string): Promise<void> {
    await this.withMutex(() => {
      if (accessToken) {
        const tokDigest = sha256Hex(accessToken);
        const rec = this.state.accessTokens[tokDigest];
        if (rec) {
          this.revokeFamily(rec.familyId);
        }
        delete this.state.accessTokens[tokDigest];
      }
      if (refreshToken) {
        const rtDigest = sha256Hex(refreshToken);
        const rec = this.state.refreshTokens[rtDigest];
        if (rec) {
          this.revokeFamily(rec.familyId);
        }
        delete this.state.refreshTokens[rtDigest];
      }
      this.persist();
    });
  }

  checkName(ip: string, rawName: string, serverId = DEFAULT_SERVER_ID): NameCheckResult {
    this.assertNameRateLimit(ip);
    const res = validateCharacterName(rawName);
    if (!res.ok) {
      return { ok: false, reason: res.code };
    }
    const key = `${serverId}:${res.uniqueKey}`;
    if (this.state.characterNames[key]) {
      return { ok: false, reason: "TAKEN" };
    }
    return { ok: true };
  }

  getCharacter(accessToken: string | null, serverId?: string): CharacterProfile | null {
    const tok = this.authenticateAccessToken(accessToken);
    const sid = serverId || tok.serverId || DEFAULT_SERVER_ID;
    const found = this.state.characters[`${sid}:${tok.accountId}`];
    return found ? { ...found, appearance: { ...found.appearance } } : null;
  }

  async createCharacter(
    ip: string,
    accessToken: string | null,
    payload: CreateCharacterPayload,
    serverId?: string
  ): Promise<CharacterProfile> {
    this.assertAuthRateLimit(ip);
    const tok = this.authenticateAccessToken(accessToken);
    const sid = serverId || tok.serverId || DEFAULT_SERVER_ID;

    if (!payload || !VALID_CLASSES.has(payload.classId) || !VALID_GENDERS.has(payload.gender)) {
      throw new OnboardingServerError(400, "INVALID_NAME");
    }
    const nameRes = validateCharacterName(payload.name);
    if (!nameRes.ok) {
      throw new OnboardingServerError(400, "INVALID_NAME");
    }

    return this.withMutex(() => {
      if (!this.state.accounts[tok.accountId]) {
        throw new OnboardingServerError(401, "UNAUTHORIZED");
      }

      const idemKey = payload.idempotencyKey?.trim();
      if (idemKey) {
        const existingIdem = this.state.idempotency[`${tok.accountId}:${sid}:${idemKey}`];
        if (existingIdem) {
          return { ...existingIdem, appearance: { ...existingIdem.appearance } };
        }
      }

      const charKey = `${sid}:${tok.accountId}`;
      if (this.state.characters[charKey]) {
        throw new OnboardingServerError(409, "CHARACTER_EXISTS");
      }

      const nameKey = `${sid}:${nameRes.uniqueKey}`;
      if (this.state.characterNames[nameKey]) {
        throw new OnboardingServerError(409, "NAME_TAKEN");
      }

      const now = this.clock();
      const created: CharacterProfile = {
        accountId: tok.accountId,
        serverId: sid,
        name: nameRes.normalized,
        nameUniqueKey: nameRes.uniqueKey,
        nameLocked: true,
        nameChangeCount: 0,
        classId: payload.classId,
        appearance: { gender: payload.gender },
        createdAt: now,
        updatedAt: now,
      };
      this.state.characters[charKey] = created;
      this.state.characterNames[nameKey] = tok.accountId;
      if (idemKey) {
        this.state.idempotency[`${tok.accountId}:${sid}:${idemKey}`] = created;
      }
      this.persist();
      return { ...created, appearance: { ...created.appearance } };
    });
  }

  async grantRenameTicket(accountId: string, serverId = DEFAULT_SERVER_ID, count = 1): Promise<number> {
    return this.withMutex(() => {
      const key = `${serverId}:${accountId}`;
      const next = Math.max(0, (this.state.renameTickets[key] ?? 0) + Math.max(1, Math.floor(count)));
      this.state.renameTickets[key] = next;
      this.persist();
      return next;
    });
  }

  async purchaseRenameTicket(accessToken: string | null, serverId?: string): Promise<{ tickets: number; gold: number }> {
    const tok = this.authenticateAccessToken(accessToken);
    const sid = serverId || tok.serverId || DEFAULT_SERVER_ID;
    return this.withMutex(() => {
      const key = `${sid}:${tok.accountId}`;
      const meta = this.state.saveMeta[key];
      if (!meta || meta.gold < RENAME_TICKET_PRICE) {
        throw new OnboardingServerError(400, "MISSING_RENAME_TICKET");
      }
      meta.gold -= RENAME_TICKET_PRICE;
      meta.updatedAt = this.clock();
      const next = (this.state.renameTickets[key] ?? 0) + 1;
      this.state.renameTickets[key] = next;
      this.persist();
      return { tickets: next, gold: meta.gold };
    });
  }

  async syncCharacterSave(
    accessToken: string | null,
    serverId: string | undefined,
    savePayload: { player?: { name?: string; gold?: number }; character?: { name?: string } }
  ): Promise<{ ok: true }> {
    const tok = this.authenticateAccessToken(accessToken);
    const sid = serverId || tok.serverId || DEFAULT_SERVER_ID;

    return this.withMutex(() => {
      const charKey = `${sid}:${tok.accountId}`;
      const authoritative = this.state.characters[charKey];
      if (!authoritative) {
        throw new OnboardingServerError(401, "UNAUTHORIZED");
      }

      const submittedPlayerName =
        typeof savePayload.player?.name === "string" ? savePayload.player.name.trim() : "";
      const submittedCharName =
        typeof savePayload.character?.name === "string" ? savePayload.character.name.trim() : "";

      if (
        (submittedPlayerName && toCharacterNameUniqueKey(submittedPlayerName) !== authoritative.nameUniqueKey) ||
        (submittedCharName && toCharacterNameUniqueKey(submittedCharName) !== authoritative.nameUniqueKey)
      ) {
        throw new OnboardingServerError(403, "SAVE_TAMPERED");
      }
      if (
        (submittedPlayerName && submittedPlayerName.normalize("NFC") !== authoritative.name) ||
        (submittedCharName && submittedCharName.normalize("NFC") !== authoritative.name)
      ) {
        throw new OnboardingServerError(403, "SAVE_TAMPERED");
      }

      const prevGold = this.state.saveMeta[charKey]?.gold ?? 0;
      const incomingGold =
        typeof savePayload.player?.gold === "number" && Number.isFinite(savePayload.player.gold)
          ? Math.max(0, Math.floor(savePayload.player.gold))
          : prevGold;
      this.state.saveMeta[charKey] = {
        gold: incomingGold,
        updatedAt: this.clock(),
      };
      this.persist();
      return { ok: true };
    });
  }

  async renameCharacter(
    ip: string,
    accessToken: string | null,
    newName: string,
    ticketItemId: string,
    serverId?: string
  ): Promise<CharacterProfile> {
    this.assertAuthRateLimit(ip);
    const tok = this.authenticateAccessToken(accessToken);
    const sid = serverId || tok.serverId || DEFAULT_SERVER_ID;

    if (ticketItemId !== RENAME_TICKET_ITEM_ID) {
      throw new OnboardingServerError(403, "MISSING_RENAME_TICKET");
    }
    const nameRes = validateCharacterName(newName);
    if (!nameRes.ok) {
      throw new OnboardingServerError(400, "INVALID_NAME");
    }

    return this.withMutex(() => {
      const charKey = `${sid}:${tok.accountId}`;
      const existing = this.state.characters[charKey];
      if (!existing) {
        throw new OnboardingServerError(401, "UNAUTHORIZED");
      }
      const ticketCount = this.state.renameTickets[charKey] ?? 0;
      if (ticketCount < 1) {
        throw new OnboardingServerError(403, "MISSING_RENAME_TICKET");
      }

      const nextNameKey = `${sid}:${nameRes.uniqueKey}`;
      const holder = this.state.characterNames[nextNameKey];
      if (holder && holder !== tok.accountId) {
        throw new OnboardingServerError(409, "NAME_TAKEN");
      }
      if (holder === tok.accountId && existing.name === nameRes.normalized) {
        throw new OnboardingServerError(409, "NAME_TAKEN");
      }

      const oldNameKey = `${sid}:${toCharacterNameUniqueKey(existing.name)}`;
      delete this.state.characterNames[oldNameKey];
      this.state.renameTickets[charKey] = ticketCount - 1;
      existing.name = nameRes.normalized;
      existing.nameUniqueKey = nameRes.uniqueKey;
      existing.nameLocked = true;
      existing.nameChangeCount += 1;
      existing.updatedAt = this.clock();
      this.state.characterNames[nextNameKey] = tok.accountId;
      this.persist();
      return { ...existing, appearance: { ...existing.appearance } };
    });
  }
}

export interface OnboardingHttpContext {
  req: http.IncomingMessage;
  res: http.ServerResponse;
  path: string;
  searchParams: URLSearchParams;
  clientIp: (req: http.IncomingMessage) => string;
  bearerToken: (req: http.IncomingMessage) => string | null;
  readBody: (req: http.IncomingMessage, maxBytes?: number) => Promise<unknown>;
  respond: (res: http.ServerResponse, status: number, body: unknown) => void;
  service: OnboardingAuthService;
}

function asString(value: unknown, maxLen = 256): string {
  return typeof value === "string" ? value.slice(0, maxLen) : "";
}

export async function handleOnboardingHttpRequest(ctx: OnboardingHttpContext): Promise<boolean> {
  const { req, res, path: urlPath, searchParams, clientIp, bearerToken, readBody, respond, service } = ctx;
  if (!urlPath.startsWith("/api/v1/auth/") && !urlPath.startsWith("/api/v1/characters")) {
    return false;
  }

  const ip = clientIp(req);
  const sendError = (err: unknown) => {
    if (err instanceof OnboardingServerError) {
      if (err.retryAfterSec) {
        res.setHeader("Retry-After", String(err.retryAfterSec));
      }
      respond(res, err.status, {
        error: err.message,
        code: err.code,
        ...(err.vars ? { vars: err.vars } : {}),
        ...(err.retryAfterSec ? { retryAfterSec: err.retryAfterSec } : {}),
      });
      return;
    }
    const status =
      err instanceof Error && "statusCode" in err && typeof err.statusCode === "number"
        ? err.statusCode
        : 500;
    respond(res, status, {
      error: status === 400 ? VI.errors.INVALID_NAME : VI.errors.NETWORK_ERROR,
      code: "NETWORK_ERROR",
    });
  };

  try {
    if (req.method === "POST" && urlPath === "/api/v1/auth/register") {
      const body = (await readBody(req, 4_096)) as Record<string, unknown>;
      const session = await service.register(
        ip,
        asString(body?.email, 260),
        asString(body?.username, 40),
        asString(body?.password, 140),
        asString(body?.serverId, 64) || DEFAULT_SERVER_ID
      );
      respond(res, 201, { session });
      return true;
    }

    if (req.method === "POST" && urlPath === "/api/v1/auth/login") {
      const body = (await readBody(req, 4_096)) as Record<string, unknown>;
      const session = await service.login(
        ip,
        asString(body?.identifier, 260),
        asString(body?.password, 140),
        asString(body?.serverId, 64) || DEFAULT_SERVER_ID
      );
      respond(res, 200, { session });
      return true;
    }

    if (req.method === "POST" && urlPath === "/api/v1/auth/guest") {
      const body = (await readBody(req, 2_048)) as Record<string, unknown>;
      const session = await service.guestLogin(
        ip,
        asString(body?.deviceId, 128),
        asString(body?.serverId, 64) || DEFAULT_SERVER_ID
      );
      respond(res, 200, { session });
      return true;
    }

    if (req.method === "POST" && urlPath === "/api/v1/auth/link-email") {
      const body = (await readBody(req, 4_096)) as Record<string, unknown>;
      const session = await service.linkEmail(
        ip,
        bearerToken(req),
        asString(body?.email, 260),
        asString(body?.username, 40),
        asString(body?.password, 140)
      );
      respond(res, 200, { session });
      return true;
    }

    if (req.method === "POST" && urlPath === "/api/v1/auth/refresh") {
      const body = (await readBody(req, 2_048)) as Record<string, unknown>;
      const session = await service.refresh(
        ip,
        asString(body?.refreshToken, 256),
        asString(body?.serverId, 64) || undefined
      );
      respond(res, 200, { session });
      return true;
    }

    if (req.method === "POST" && urlPath === "/api/v1/auth/logout") {
      const body = (await readBody(req, 2_048).catch(() => ({}))) as Record<string, unknown>;
      await service.logout(bearerToken(req), asString(body?.refreshToken, 256) || undefined);
      respond(res, 200, { ok: true });
      return true;
    }

    if (req.method === "GET" && urlPath === "/api/v1/characters/check-name") {
      const rawName = searchParams.get("name") ?? "";
      const serverId = searchParams.get("serverId") || DEFAULT_SERVER_ID;
      const result = service.checkName(ip, rawName, serverId);
      respond(res, 200, result);
      return true;
    }

    if (req.method === "GET" && urlPath === "/api/v1/characters/me") {
      const serverId = searchParams.get("serverId") || undefined;
      const character = service.getCharacter(bearerToken(req), serverId);
      respond(res, 200, { character });
      return true;
    }

    if (req.method === "POST" && urlPath === "/api/v1/characters") {
      const body = (await readBody(req, 4_096)) as Record<string, unknown>;
      const headerIdem = typeof req.headers["idempotency-key"] === "string" ? req.headers["idempotency-key"] : "";
      const payload: CreateCharacterPayload = {
        classId: asString(body?.classId, 32) as ClassId,
        gender: asString(body?.gender, 16) as HeroGender,
        name: asString(body?.name, 64),
        idempotencyKey: asString(body?.idempotencyKey, 128) || headerIdem || undefined,
      };
      const character = await service.createCharacter(
        ip,
        bearerToken(req),
        payload,
        asString(body?.serverId, 64) || undefined
      );
      respond(res, 201, { character });
      return true;
    }

    if (req.method === "POST" && urlPath === "/api/v1/characters/rename") {
      const body = (await readBody(req, 4_096)) as Record<string, unknown>;
      const character = await service.renameCharacter(
        ip,
        bearerToken(req),
        asString(body?.newName, 64),
        asString(body?.ticketItemId, 64),
        asString(body?.serverId, 64) || undefined
      );
      respond(res, 200, { character });
      return true;
    }

    if (req.method === "POST" && urlPath === "/api/v1/characters/purchase-ticket") {
      const body = (await readBody(req, 1_024).catch(() => ({}))) as Record<string, unknown>;
      const resData = await service.purchaseRenameTicket(
        bearerToken(req),
        asString(body?.serverId, 64) || undefined
      );
      respond(res, 200, resData);
      return true;
    }

    if (req.method === "POST" && urlPath === "/api/v1/characters/save") {
      const body = (await readBody(req, 131_072)) as Record<string, unknown>;
      const result = await service.syncCharacterSave(
        bearerToken(req),
        asString(body?.serverId, 64) || undefined,
        (body?.save as { player?: { name?: string; gold?: number }; character?: { name?: string } }) ?? {}
      );
      respond(res, 200, result);
      return true;
    }

    respond(res, 404, { error: "Endpoint không tồn tại.", code: "NETWORK_ERROR" });
    return true;
  } catch (err) {
    sendError(err);
    return true;
  }
}
