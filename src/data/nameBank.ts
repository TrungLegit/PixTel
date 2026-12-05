import { validateCharacterName } from "../systems/validators";

export type HeroGender = "male" | "female";

const MALE_PREFIXES: readonly string[] = [
  "Quang",
  "Hỏa",
  "Băng",
  "Thiên",
  "Bạch",
  "Lục",
  "Phong",
  "Tinh",
  "Ánh",
  "Hoàng",
  "Khôi",
  "Nhật",
  "Tia",
  "Sấm",
  "Lôi",
  "Lăng",
];

const MALE_SUFFIXES: readonly string[] = [
  "Khải",
  "Long",
  "Vũ",
  "Vân",
  "Kiếm",
  "Sắc",
  "Minh",
  "Phong",
  "Kính",
  "Hải",
  "Bảo",
  "Huy",
  "Sơn",
  "Ưng",
  "Triệu",
  "Tâm",
];

const FEMALE_PREFIXES: readonly string[] = [
  "Nguyệt",
  "Ngọc",
  "Băng",
  "Lam",
  "Hồng",
  "Tinh",
  "Diệp",
  "Thu",
  "Thanh",
  "Minh",
  "Bích",
  "Kim",
  "Thảo",
  "Sắc",
  "Hạ",
  "Xuân",
];

const FEMALE_SUFFIXES: readonly string[] = [
  "Anh",
  "Chi",
  "Linh",
  "Nhi",
  "Yến",
  "Vân",
  "Vy",
  "Trúc",
  "Mai",
  "Lan",
  "Ngân",
  "Cầm",
  "Khánh",
  "Mi",
  "Sa",
  "Tiên",
];

function buildValidCombinations(
  prefixes: readonly string[],
  suffixes: readonly string[]
): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const prefix of prefixes) {
    for (const suffix of suffixes) {
      if (prefix === suffix) continue;
      const candidate = `${prefix} ${suffix}`;
      const check = validateCharacterName(candidate);
      if (check.ok && !seen.has(check.uniqueKey)) {
        seen.add(check.uniqueKey);
        list.push(check.normalized);
      }
    }
  }
  return list;
}

export const MALE_NAME_BANK: readonly string[] = buildValidCombinations(
  MALE_PREFIXES,
  MALE_SUFFIXES
);

export const FEMALE_NAME_BANK: readonly string[] = buildValidCombinations(
  FEMALE_PREFIXES,
  FEMALE_SUFFIXES
);

export function getNameBankForGender(gender: HeroGender): readonly string[] {
  return gender === "female" ? FEMALE_NAME_BANK : MALE_NAME_BANK;
}

export function getNameBankCount(gender?: HeroGender): number {
  if (gender) return getNameBankForGender(gender).length;
  return MALE_NAME_BANK.length + FEMALE_NAME_BANK.length;
}

export function pickRandomCharacterName(
  gender: HeroGender,
  previousName = "",
  randomFn: () => number = Math.random
): string {
  const bank = getNameBankForGender(gender);
  if (bank.length === 0) return gender === "female" ? "Nguyệt Linh" : "Quang Khải";
  const prevClean = previousName.trim().toLowerCase();
  if (bank.length === 1) return bank[0];

  let idx = Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * bank.length);
  if (bank[idx].toLowerCase() === prevClean) {
    idx = (idx + 1 + Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * (bank.length - 1))) % bank.length;
  }
  return bank[idx];
}
