export interface BannedWordConfig {
  readonly profanityRoots: readonly string[];
  readonly profanityTokens: readonly string[];
  readonly reservedNames: readonly string[];
}

const DEFAULT_PROFANITY_ROOTS: readonly string[] = [
  "nigg",
  "fagg",
  "fuck",
  "fuk",
  "shit",
  "bitch",
  "cunt",
  "dick",
  "cock",
  "pussy",
  "porn",
  "nazi",
  "hitler",
  "whore",
  "slut",
  "chode",
  "rape",
  "ditme",
  "duma",
  "dume",
  "dkm",
  "dmm",
  "vcl",
  "vkl",
  "concac",
  "cailon",
  "daubuoi",
  "conchodien",
  "matday",
  "súc vật",
];

const DEFAULT_PROFANITY_TOKENS: readonly string[] = [
  "dit",
  "lon",
  "loz",
  "cac",
  "cak",
  "buoi",
  "deo",
  "dm",
  "dkm",
  "dmm",
  "vcl",
  "vkl",
  "vl",
  "cc",
  "cl",
  "chode",
  "ngu",
  "fuck",
  "shit",
  "bitch",
  "dick",
  "cock",
  "porn",
  "cunt",
];

/** System roles, game brand, and story/NPC/Boss entities blocked from impersonation. */
const DEFAULT_RESERVED_NAMES: readonly string[] = [
  "admin",
  "administrator",
  "gm",
  "gamemaster",
  "mod",
  "moderator",
  "system",
  "support",
  "staff",
  "root",
  "pixtel",
  "aethel",
  "elian",
  "kael",
  "mira",
  "veyra",
  "orin",
  "vaelor",
  "eraser",
  "theeraser",
  "xingwarden",
  "blightprism",
  "blightroot",
  "gildednull",
  "beachwarden",
  "marshblight",
  "volcanonull",
  "icecavenull",
  "nullslime",
];

let activeConfig: BannedWordConfig = {
  profanityRoots: DEFAULT_PROFANITY_ROOTS,
  profanityTokens: DEFAULT_PROFANITY_TOKENS,
  reservedNames: DEFAULT_RESERVED_NAMES,
};

export function getBannedWordConfig(): BannedWordConfig {
  return activeConfig;
}

export function configureBannedWords(patch: Partial<BannedWordConfig>): BannedWordConfig {
  activeConfig = {
    profanityRoots: patch.profanityRoots ?? activeConfig.profanityRoots,
    profanityTokens: patch.profanityTokens ?? activeConfig.profanityTokens,
    reservedNames: patch.reservedNames ?? activeConfig.reservedNames,
  };
  return activeConfig;
}

export function resetBannedWordConfig(): BannedWordConfig {
  activeConfig = {
    profanityRoots: DEFAULT_PROFANITY_ROOTS,
    profanityTokens: DEFAULT_PROFANITY_TOKENS,
    reservedNames: DEFAULT_RESERVED_NAMES,
  };
  return activeConfig;
}
