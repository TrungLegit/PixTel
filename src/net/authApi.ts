import type { ClassId } from "../data/types";
import type { HeroGender } from "../data/nameBank";
import type { NameErrorCode } from "../systems/validators";
import { VI, formatI18n } from "../i18n/vi";

export type AuthErrorCode =
  | "INVALID_EMAIL"
  | "INVALID_USERNAME"
  | "USERNAME_BANNED"
  | "WEAK_PASSWORD"
  | "INVALID_CREDENTIALS"
  | "EMAIL_TAKEN"
  | "USERNAME_TAKEN"
  | "RATE_LIMITED"
  | "ACCOUNT_LOCKED"
  | "UNAUTHORIZED"
  | "SESSION_EXPIRED"
  | "NOT_GUEST"
  | "CHARACTER_EXISTS"
  | "NAME_TAKEN"
  | "INVALID_NAME"
  | "MISSING_RENAME_TICKET"
  | "SAVE_TAMPERED"
  | "NETWORK_ERROR";

export function formatAuthErrorMessage(
  code: AuthErrorCode,
  vars?: Record<string, string | number>
): string {
  const template = VI.errors[code] ?? VI.errors.NETWORK_ERROR;
  return vars ? formatI18n(template, vars) : template;
}

export class AuthError extends Error {
  readonly code: AuthErrorCode;
  readonly vars?: Record<string, string | number>;
  readonly retryAfterSec?: number;

  constructor(
    code: AuthErrorCode,
    message?: string,
    vars?: Record<string, string | number>,
    retryAfterSec?: number
  ) {
    super(message || formatAuthErrorMessage(code, vars));
    this.name = "AuthError";
    this.code = code;
    this.vars = vars;
    this.retryAfterSec = retryAfterSec;
  }
}

export type AccountKind = "user" | "guest";

export interface AuthSession {
  accountId: string;
  username: string;
  email?: string;
  token: string;
  refreshToken: string;
  expiresAt: number;
  kind: AccountKind;
  serverId: string;
}

export interface CharacterAppearance {
  gender: HeroGender;
}

export interface CharacterProfile {
  accountId: string;
  serverId: string;
  name: string;
  nameUniqueKey: string;
  nameLocked: boolean;
  nameChangeCount: number;
  classId: ClassId;
  appearance: CharacterAppearance;
  createdAt: number;
  updatedAt: number;
}

export interface CreateCharacterPayload {
  classId: ClassId;
  gender: HeroGender;
  name: string;
  idempotencyKey?: string;
}

export interface ServerInfo {
  id: string;
  name: string;
  kind: "local" | "online";
  authMode?: "remote" | "supabase";
  url?: string;
  status: "available" | "busy" | "full" | "maintenance" | "offline";
  onlinePlayers?: number;
  capacity?: number;
}

export interface NameCheckResult {
  ok: boolean;
  reason?: NameErrorCode;
}

export interface AuthApi {
  readonly serverId: string;
  readonly kind: "local" | "online";
  register(email: string, username: string, password: string): Promise<AuthSession>;
  login(identifier: string, password: string): Promise<AuthSession>;
  guestLogin(deviceId: string): Promise<AuthSession>;
  linkEmail(email: string, username: string, password: string): Promise<AuthSession>;
  logout(): Promise<void>;
  refresh(): Promise<AuthSession>;
  requestPasswordReset?(identifier: string): Promise<void>;
  completePasswordReset?(newPassword: string): Promise<AuthSession | null>;
  checkName(name: string, signal?: AbortSignal): Promise<NameCheckResult>;
  createCharacter(payload: CreateCharacterPayload): Promise<CharacterProfile>;
  renameCharacter(newName: string, ticketItemId: string): Promise<CharacterProfile>;
  getServers(): Promise<ServerInfo[]>;
  getCharacter?(signal?: AbortSignal): Promise<CharacterProfile | null>;
}
