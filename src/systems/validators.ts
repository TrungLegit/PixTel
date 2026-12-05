import { getBannedWordConfig } from "../data/bannedWords";

export type NameErrorCode =
  | "TOO_SHORT"
  | "TOO_LONG"
  | "INVALID_CHAR"
  | "BANNED"
  | "RESERVED"
  | "TAKEN"
  | "NETWORK";

export type CredentialErrorCode =
  | "INVALID_EMAIL"
  | "INVALID_USERNAME"
  | "USERNAME_BANNED"
  | "WEAK_PASSWORD";

export interface EmailValidationResult {
  ok: boolean;
  normalized: string;
  code?: "INVALID_EMAIL";
}

export interface UsernameValidationResult {
  ok: boolean;
  normalized: string;
  uniqueKey: string;
  code?: "INVALID_USERNAME" | "USERNAME_BANNED";
}

export interface PasswordValidationResult {
  ok: boolean;
  strength: 0 | 1 | 2 | 3 | 4;
  code?: "WEAK_PASSWORD";
}

export interface NameValidationResult {
  ok: boolean;
  normalized: string;
  uniqueKey: string;
  code?: NameErrorCode;
}

/** Embedded blocklist of >= 110 common weak passwords (client + server parity). */
export const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "123456789a",
  "1234567a",
  "123456a",
  "1234abcd",
  "1234qwer",
  "123qwe123",
  "123qweasd",
  "11111111",
  "00000000",
  "22222222",
  "33333333",
  "44444444",
  "55555555",
  "66666666",
  "77777777",
  "88888888",
  "99999999",
  "password",
  "password1",
  "password12",
  "password123",
  "password1234",
  "passw0rd",
  "p@ssword1",
  "qwerty12",
  "qwerty123",
  "qwertyuiop",
  "qazwsx12",
  "qazwsxedc",
  "asdf1234",
  "asdfghjk",
  "zxcvbnm1",
  "abc12345",
  "abcd1234",
  "abcdefg1",
  "admin123",
  "admin1234",
  "administrator",
  "root1234",
  "guest123",
  "letmein1",
  "welcome1",
  "welcome123",
  "monkey123",
  "dragon12",
  "dragon123",
  "master12",
  "princess1",
  "football1",
  "baseball1",
  "soccer12",
  "iloveyou1",
  "sunshine1",
  "trustno1",
  "superman1",
  "batman123",
  "shadow12",
  "michael1",
  "jennifer1",
  "jordan23",
  "charlie1",
  "robert12",
  "thomas12",
  "hunter12",
  "buster12",
  "pepper12",
  "ginger12",
  "access14",
  "freedom1",
  "secret12",
  "testing1",
  "test1234",
  "changeme1",
  "login123",
  "pass1234",
  "default1",
  "user1234",
  "player12",
  "player123",
  "gamer123",
  "pixtel12",
  "pixtel123",
  "aethel16",
  "matkhau1",
  "matkhau12",
  "matkhau123",
  "vietnam1",
  "vietnam12",
  "vietnam123",
  "saigon12",
  "hanoi123",
  "anhyeuem1",
  "emyeuanh1",
  "khongbiet1",
  "khongcomatkhau1",
  "01234567",
  "12121212",
  "13131313",
  "11223344",
  "10203040",
  "98765432",
  "987654321",
  "87654321",
  "zaq12wsx",
  "1q2w3e4r",
  "1qaz2wsx",
  "a1b2c3d4",
  "aa123456",
  "ab123456",
  "abcd12345",
  "q1w2e3r4",
]);

const EMAIL_REGEX =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

const USERNAME_REGEX = /^[A-Za-z_][A-Za-z0-9_]{3,19}$/;

/** Strictly allows ASCII letters, ASCII digits, ASCII space, and precomposed Vietnamese Latin letters after NFC. */
const ALLOWED_NAME_CHAR_REGEX =
  /^[A-Za-z0-9 ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ]+$/;

const CONTROL_OR_INVISIBLE_REGEX = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/;

function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize("NFC")
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function foldPlainLower(input: string): string {
  return stripVietnameseDiacritics(input).toLowerCase();
}

function foldLeetLower(input: string): string {
  return foldPlainLower(input)
    .replace(/[1!|]/g, "i")
    .replace(/3/g, "e")
    .replace(/0/g, "o")
    .replace(/[4@]/g, "a")
    .replace(/[$5]/g, "s")
    .replace(/7/g, "t");
}

function matchesBannedModeration(raw: string): boolean {
  const cfg = getBannedWordConfig();
  const variants = [foldPlainLower(raw), foldLeetLower(raw)];
  for (const variant of variants) {
    const collapsed = variant.replace(/[^a-z0-9]+/g, "");
    const deduped = collapsed.replace(/(.)\1{2,}/g, "$1$1");
    for (const root of cfg.profanityRoots) {
      const normalizedRoot = foldPlainLower(root).replace(/[^a-z0-9]+/g, "");
      if (normalizedRoot && (collapsed.includes(normalizedRoot) || deduped.includes(normalizedRoot))) {
        return true;
      }
    }
    const tokens = variant.replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
    const tokenSet = new Set(cfg.profanityTokens.map((t) => foldPlainLower(t)));
    for (const tok of tokens) {
      if (tokenSet.has(tok)) return true;
    }
  }
  return false;
}

function matchesReservedModeration(raw: string): boolean {
  const cfg = getBannedWordConfig();
  const plainKey = foldPlainLower(raw).replace(/[^a-z0-9]+/g, "");
  const leetKey = foldLeetLower(raw).replace(/[^a-z0-9]+/g, "");
  const tokens = foldPlainLower(raw)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  for (const r of cfg.reservedNames) {
    const rk = foldPlainLower(r).replace(/[^a-z0-9]+/g, "");
    if (!rk) continue;
    if (plainKey === rk || leetKey === rk) return true;
    if (tokens.includes(rk)) return true;
    if (rk.length >= 4 && (plainKey.startsWith(rk) || plainKey.includes(rk))) {
      return true;
    }
  }
  return false;
}

export function normalizeCharacterName(raw: string): string {
  return raw.normalize("NFC").trim().replace(/ +/g, " ");
}

export function toCharacterNameUniqueKey(raw: string): string {
  return foldPlainLower(normalizeCharacterName(raw)).replace(/\s+/g, "");
}

export function validateEmail(raw: string): EmailValidationResult {
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > 254) {
    return { ok: false, normalized, code: "INVALID_EMAIL" };
  }
  const atIdx = normalized.indexOf("@");
  if (atIdx <= 0) {
    return { ok: false, normalized, code: "INVALID_EMAIL" };
  }
  const local = normalized.slice(0, atIdx);
  if (local.length > 64 || local.includes("..") || local.startsWith(".") || local.endsWith(".")) {
    return { ok: false, normalized, code: "INVALID_EMAIL" };
  }
  if (!EMAIL_REGEX.test(normalized)) {
    return { ok: false, normalized, code: "INVALID_EMAIL" };
  }
  return { ok: true, normalized };
}

export function validateUsername(raw: string): UsernameValidationResult {
  const normalized = raw.trim();
  const uniqueKey = normalized.toLowerCase();
  if (!USERNAME_REGEX.test(normalized)) {
    return { ok: false, normalized, uniqueKey, code: "INVALID_USERNAME" };
  }
  if (matchesBannedModeration(normalized) || matchesReservedModeration(normalized)) {
    return { ok: false, normalized, uniqueKey, code: "USERNAME_BANNED" };
  }
  return { ok: true, normalized, uniqueKey };
}

export function getPasswordStrength(raw: string): 0 | 1 | 2 | 3 | 4 {
  if (!raw || raw.length < 8) return 0;
  if (COMMON_PASSWORDS.has(raw.trim().toLowerCase())) return 0;
  let score = 1;
  if (raw.length >= 10) score += 1;
  if (/[a-z]/.test(raw) && /[A-Z]/.test(raw) && /[0-9]/.test(raw)) score += 1;
  if (/[^A-Za-z0-9]/.test(raw) || raw.length >= 14) score += 1;
  return Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
}

export function validatePassword(raw: string): PasswordValidationResult {
  if (typeof raw !== "string" || raw.length < 8 || raw.length > 128) {
    return { ok: false, strength: 0, code: "WEAK_PASSWORD" };
  }
  if (!/[A-Za-z]/.test(raw) || !/[0-9]/.test(raw)) {
    return { ok: false, strength: 0, code: "WEAK_PASSWORD" };
  }
  if (COMMON_PASSWORDS.has(raw.trim().toLowerCase())) {
    return { ok: false, strength: 0, code: "WEAK_PASSWORD" };
  }
  return { ok: true, strength: getPasswordStrength(raw) };
}

export function validateCharacterName(raw: string): NameValidationResult {
  if (typeof raw !== "string") {
    return { ok: false, normalized: "", uniqueKey: "", code: "TOO_SHORT" };
  }
  if (CONTROL_OR_INVISIBLE_REGEX.test(raw) || /[\r\n\t]/.test(raw)) {
    return { ok: false, normalized: "", uniqueKey: "", code: "INVALID_CHAR" };
  }
  const normalized = normalizeCharacterName(raw);
  const uniqueKey = toCharacterNameUniqueKey(normalized);

  if (normalized.length < 2) {
    return { ok: false, normalized, uniqueKey, code: "TOO_SHORT" };
  }
  if (normalized.length > 12) {
    return { ok: false, normalized, uniqueKey, code: "TOO_LONG" };
  }
  if (!ALLOWED_NAME_CHAR_REGEX.test(normalized)) {
    return { ok: false, normalized, uniqueKey, code: "INVALID_CHAR" };
  }
  const spaceCount = normalized.split(" ").length - 1;
  if (spaceCount > 1) {
    return { ok: false, normalized, uniqueKey, code: "INVALID_CHAR" };
  }
  if (/^\d+$/.test(normalized.replace(/ /g, ""))) {
    return { ok: false, normalized, uniqueKey, code: "INVALID_CHAR" };
  }
  if (matchesBannedModeration(normalized)) {
    return { ok: false, normalized, uniqueKey, code: "BANNED" };
  }
  if (matchesReservedModeration(normalized)) {
    return { ok: false, normalized, uniqueKey, code: "RESERVED" };
  }
  return { ok: true, normalized, uniqueKey };
}
