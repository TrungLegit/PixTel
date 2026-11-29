import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { chmod, mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const PASSWORD_HASH_BYTES = 64;
const PASSWORD_SALT_BYTES = 16;
const FAKE_SALT = Buffer.from("pixtel-auth-fake-salt");

interface StoredAccount {
  id: string;
  username: string;
  usernameKey: string;
  salt: string;
  passwordHash: string;
  createdAt: number;
}

interface StoredAccountFile {
  accounts: StoredAccount[];
}

interface ActiveSession {
  accountId: string;
  expiresAt: number;
}

export interface AuthenticatedAccount {
  username: string;
}

export interface AccountSession extends AuthenticatedAccount {
  token: string;
  expiresAt: number;
}

function hashPassword(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, PASSWORD_HASH_BYTES, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

function tokenKey(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export class AccountAuthService {
  private readonly accounts = new Map<string, StoredAccount>();
  private readonly sessions = new Map<string, ActiveSession>();
  private registrationQueue: Promise<void> = Promise.resolve();

  private constructor(private readonly storePath: string) {}

  static async open(storePath: string): Promise<AccountAuthService> {
    const service = new AccountAuthService(storePath);
    try {
      const parsed = JSON.parse(await readFile(storePath, "utf8")) as StoredAccountFile;
      if (!parsed || !Array.isArray(parsed.accounts)) {
        throw new Error("Account store has an invalid shape.");
      }
      for (const account of parsed.accounts) {
        if (
          !account ||
          typeof account.id !== "string" ||
          typeof account.username !== "string" ||
          typeof account.usernameKey !== "string" ||
          typeof account.salt !== "string" ||
          typeof account.passwordHash !== "string"
        ) {
          throw new Error("Account store contains an invalid account record.");
        }
        service.accounts.set(account.usernameKey, account);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    return service;
  }

  async register(usernameInput: unknown, passwordInput: unknown): Promise<AccountSession> {
    const username = typeof usernameInput === "string" ? usernameInput.trim() : "";
    const password = typeof passwordInput === "string" ? passwordInput : "";
    const usernameKey = username.toLowerCase();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) {
      throw new Error("Tên đăng nhập phải dài 3–16 ký tự, chỉ gồm chữ, số hoặc _.");
    }
    if (password.length < 10 || password.length > 128) {
      throw new Error("Mật khẩu phải dài từ 10 đến 128 ký tự.");
    }

    let release!: () => void;
    const previous = this.registrationQueue;
    this.registrationQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      if (this.accounts.has(usernameKey)) {
        throw new Error("Tên đăng nhập này đã được sử dụng.");
      }
      const salt = randomBytes(PASSWORD_SALT_BYTES);
      const account: StoredAccount = {
        id: randomBytes(16).toString("hex"),
        username,
        usernameKey,
        salt: salt.toString("hex"),
        passwordHash: (await hashPassword(password, salt)).toString("hex"),
        createdAt: Date.now(),
      };
      this.accounts.set(usernameKey, account);
      try {
        await this.persist();
      } catch (error) {
        this.accounts.delete(usernameKey);
        throw error;
      }
      return this.createSession(account);
    } finally {
      release();
    }
  }

  async login(usernameInput: unknown, passwordInput: unknown): Promise<AccountSession> {
    const username = typeof usernameInput === "string" ? usernameInput.trim() : "";
    const password = typeof passwordInput === "string" ? passwordInput : "";
    const account = this.accounts.get(username.toLowerCase());
    const salt = account ? Buffer.from(account.salt, "hex") : FAKE_SALT;
    const expected = account ? Buffer.from(account.passwordHash, "hex") : null;
    const actual = await hashPassword(password.slice(0, 128), salt);
    const valid =
      account !== undefined &&
      expected !== null &&
      expected.length === actual.length &&
      timingSafeEqual(expected, actual);
    if (!valid) throw new Error("Tên đăng nhập hoặc mật khẩu không chính xác.");
    return this.createSession(account);
  }

  authenticate(token: string | null): AuthenticatedAccount | null {
    if (!token) return null;
    const key = tokenKey(token);
    const session = this.sessions.get(key);
    if (!session) return null;
    if (session.expiresAt <= Date.now()) {
      this.sessions.delete(key);
      return null;
    }
    const account = [...this.accounts.values()].find((entry) => entry.id === session.accountId);
    return account ? { username: account.username } : null;
  }

  logout(token: string | null) {
    if (token) this.sessions.delete(tokenKey(token));
  }

  private createSession(account: StoredAccount): AccountSession {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = Date.now() + SESSION_TTL_MS;
    this.sessions.set(tokenKey(token), { accountId: account.id, expiresAt });
    for (const [key, session] of this.sessions) {
      if (session.expiresAt <= Date.now()) this.sessions.delete(key);
    }
    return { token, username: account.username, expiresAt };
  }

  private async persist() {
    const storeDirectory = dirname(this.storePath);
    await mkdir(storeDirectory, { recursive: true, mode: 0o700 });
    await chmod(storeDirectory, 0o700);
    const tempPath = `${this.storePath}.${randomBytes(8).toString("hex")}.tmp`;
    const contents = JSON.stringify({ accounts: [...this.accounts.values()] satisfies StoredAccountFile["accounts"] });
    try {
      await writeFile(tempPath, contents, { encoding: "utf8", mode: 0o600, flag: "wx" });
      await rename(tempPath, this.storePath);
    } catch (error) {
      await unlink(tempPath).catch(() => {});
      throw new Error("Could not securely persist account data.", { cause: error });
    }
  }
}
