import { CLASSES } from "../data/classes";
import { ITEMS } from "../data/items";
import { getBiomeAtTile, TILE_SIZE, WAYPOINTS } from "../data/worldConfig";
import type {
  AutoSellMode,
  EquipSlot,
  HeroGender,
  InfusableElement,
  ItemInstance,
  MapId,
  Rarity,
  SaveDataV2,
  SaveDataV3,
  SavedCharacterMeta,
  StatBonus,
  WeaponSkillId,
} from "../data/types";
import { WEAPON_SKILLS } from "../data/weaponSkills";
import { MAP_CATALOG } from "../data/maps";
import type { CloudSaveProvider } from "../net/cloudSaveClient";
import { VI } from "../i18n/vi";
import { DEFAULT_HERO_NAME, MAX_PLAYER_NAME_LENGTH } from "../utils/playerName";
import {
  isDefaultPlayerProfile,
  sanitizeAchievementCounters,
  sanitizePlayerProfile,
  sanitizeUnlockedAchievements,
} from "../data/achievements";

const SAVE_KEY = "pixtel_openworld_save_v3";
const HIDDEN_UNLOCKS_KEY = "pixtel_hidden_unlocks_v1";
const GUEST_SAVE_KEY = "pixtel_guest_save_v1";
const GUEST_SAVE_BACKUP_KEY = "pixtel_guest_save_backup_v2";
const GUEST_HIDDEN_UNLOCKS_KEY = "pixtel_guest_hidden_unlocks_v1";
const ACCOUNT_SAVE_PREFIX = "pixtel_save_";
const ACCOUNT_SAVE_BACKUP_PREFIX = "pixtel_save_backup_v2:";
// Safe headroom above the 80-slot T4 bag/stash cap so temporary over-cap unequipped or migrated gear is never silently truncated.
const MAX_SAVED_ITEMS = 96;
const MAX_LIST_SIZE = 5000;
const MAX_TIMESTAMP_MS = 9_999_999_999_999;
const SAFE_ID_PATTERN = /^[A-Za-z0-9:_-]{1,96}$/;
const UNSAFE_RECORD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const VALID_CLASSES = new Set(CLASSES.map((entry) => entry.id));
const VALID_SLOTS: readonly EquipSlot[] = ["weapon", "helmet", "armor", "accessory"];
const VALID_ELEMENTS: readonly InfusableElement[] = [
  "fire",
  "ice",
  "nature",
  "volt",
  "void",
  "chroma",
  "wind",
  "quake",
];
const VALID_RARITIES: readonly Rarity[] = ["common", "uncommon", "rare", "epic", "cursed", "legendary"];
const VALID_AUTO_SELL_MODES: readonly AutoSellMode[] = ["off", "common", "uncommon", "rare"];
const BONUS_KEYS: readonly (keyof StatBonus)[] = [
  "atk",
  "mag",
  "def",
  "maxHp",
  "hpRegen",
  "spd",
  "aspdPct",
  "crit",
  "critRate",
  "critDmgPct",
  "moveSpeed",
  "moveSpeedPct",
  "lifestealPct",
  "fireResPct",
  "elementBonus",
  "maxStamina",
  "staminaCostPct",
  "poiseBreakPct",
  "skillCdPct",
  "projDmgPct",
  "projSpeedPct",
  "rangePct",
  "armorPenPct",
];

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMapId(value: unknown): value is MapId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MAP_CATALOG, value);
}

function isSafeIdKey(key: string): boolean {
  return !UNSAFE_RECORD_KEYS.has(key) && SAFE_ID_PATTERN.test(key);
}

function finiteNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const clamped = Math.max(min, Math.min(max, value));
  return Object.is(clamped, -0) ? 0 : clamped;
}

function finiteInteger(value: unknown, fallback: number, min: number, max: number): number {
  const rounded = Math.round(finiteNumber(value, fallback, min, max));
  return Object.is(rounded, -0) ? 0 : rounded;
}

function cleanIdList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const cleaned = value.filter(
    (entry): entry is string =>
      typeof entry === "string" && SAFE_ID_PATTERN.test(entry)
  );
  return Array.from(new Set(cleaned)).slice(0, MAX_LIST_SIZE);
}

function sanitizeMapIdListRecord(value: unknown): Partial<Record<MapId, string[]>> {
  if (!isRecord(value)) return {};
  const result: Partial<Record<MapId, string[]>> = {};
  for (const mapId of Object.keys(MAP_CATALOG) as MapId[]) {
    if (Array.isArray(value[mapId])) result[mapId] = cleanIdList(value[mapId]);
  }
  return result;
}

function sanitizeBonusStats(value: unknown): StatBonus | undefined {
  if (!isRecord(value)) return undefined;
  const result: Partial<StatBonus> = {};
  for (const key of BONUS_KEYS) {
    const raw = value[key];
    if (typeof raw === "number" && Number.isFinite(raw)) {
      const clamped = Math.max(-10000, Math.min(10000, raw));
      result[key] = Object.is(clamped, -0) ? 0 : clamped;
    }
  }
  return Object.keys(result).length > 0 ? result as StatBonus : undefined;
}

function allocateUniqueUid(
  rawUid: unknown,
  defId: string,
  scope: string,
  index: number,
  usedUids: Set<string>
): string {
  if (typeof rawUid === "string" && rawUid.length > 0 && rawUid.length <= 100 && !usedUids.has(rawUid)) {
    usedUids.add(rawUid);
    return rawUid;
  }
  const safeDef = defId.slice(0, 64);
  const base = `repair_${scope}_${safeDef}_${index}`.slice(0, 96);
  let candidate = base;
  let suffix = 1;
  while (usedUids.has(candidate)) {
    candidate = `${base.slice(0, 90)}_${suffix}`;
    suffix += 1;
  }
  usedUids.add(candidate);
  return candidate;
}

function sanitizeItem(
  value: unknown,
  index: number,
  usedUids: Set<string>,
  scope: string,
  requiredSlot?: EquipSlot
): ItemInstance | null {
  if (!isRecord(value) || typeof value.defId !== "string") return null;
  const def = ITEMS[value.defId];
  if (!def || (requiredSlot && (def.category !== "equipment" || def.slot !== requiredSlot))) return null;
  const uid = allocateUniqueUid(value.uid, value.defId, scope, index, usedUids);
  const instance: ItemInstance = {
    uid,
    defId: value.defId,
    qty: finiteInteger(value.qty, 1, 1, 9999),
    enhanceLevel: def.category === "equipment" ? finiteInteger(value.enhanceLevel, 0, 0, 10) : 0,
  };
  if (typeof value.pityBonus === "number" && Number.isFinite(value.pityBonus)) {
    instance.pityBonus = finiteInteger(value.pityBonus, 0, 0, 100);
  }
  if (typeof value.infusedElement === "string" && VALID_ELEMENTS.includes(value.infusedElement as InfusableElement)) {
    instance.infusedElement = value.infusedElement as InfusableElement;
  }
  if (
    def.category === "equipment" &&
    typeof value.requiredLevel === "number" &&
    Number.isFinite(value.requiredLevel)
  ) {
    instance.requiredLevel = finiteInteger(value.requiredLevel, 1, 1, 100);
  }
  const bonusStats = sanitizeBonusStats(value.bonusStats);
  if (bonusStats) instance.bonusStats = bonusStats;
  return instance;
}

function sanitizeItemList(value: unknown, usedUids: Set<string>, scope: string): ItemInstance[] {
  if (!Array.isArray(value)) return [];
  const result: ItemInstance[] = [];
  for (const [index, raw] of value.slice(0, MAX_LIST_SIZE).entries()) {
    if (result.length >= MAX_SAVED_ITEMS) break;
    const item = sanitizeItem(raw, index, usedUids, scope);
    if (item) result.push(item);
  }
  return result;
}

function sanitizeQuestState(value: unknown): SaveDataV2["quests"] {
  if (!isRecord(value)) return {};
  const quests: SaveDataV2["quests"] = {};
  for (const [key, raw] of Object.entries(value).slice(0, 256)) {
    if (!isSafeIdKey(key) || !isRecord(raw)) continue;
    const questId = typeof raw.questId === "string" && SAFE_ID_PATTERN.test(raw.questId)
      ? raw.questId
      : key;
    const state = raw.state;
    if (!questId || !["available", "active", "completable", "completed"].includes(String(state))) continue;
    const counts: Record<string, number> = {};
    if (isRecord(raw.counts)) {
      for (const [objectiveId, count] of Object.entries(raw.counts).slice(0, 64)) {
        if (!isSafeIdKey(objectiveId)) continue;
        counts[objectiveId] = finiteInteger(count, 0, 0, 1_000_000);
      }
    }
    quests[key] = {
      questId,
      state: state as SaveDataV2["quests"][string]["state"],
      counts,
      completions: finiteInteger(raw.completions, 0, 0, 100_000),
    };
  }
  return quests;
}

function sanitizeCounterRecord(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};
  const result: Record<string, number> = {};
  for (const [key, count] of Object.entries(value).slice(0, 256)) {
    if (!isSafeIdKey(key)) continue;
    result[key] = finiteInteger(count, 0, 0, 1_000_000);
  }
  return result;
}

function sanitizeGachaState(value: unknown): SaveDataV2["gachaState"] {
  if (!isRecord(value)) return undefined;
  const history = Array.isArray(value.history)
    ? value.history.slice(-100).flatMap((raw) => {
        if (!isRecord(raw)) return [];
        if (
          typeof raw.itemId !== "string" ||
          raw.itemId.length === 0 ||
          typeof raw.bannerId !== "string" ||
          raw.bannerId.length === 0 ||
          typeof raw.rarity !== "string" ||
          !VALID_RARITIES.includes(raw.rarity as Rarity)
        ) {
          return [];
        }
        return [{
          itemId: raw.itemId.slice(0, 96),
          bannerId: raw.bannerId.slice(0, 96),
          rarity: raw.rarity as Rarity,
          at: finiteInteger(raw.at, 0, 0, MAX_TIMESTAMP_MS),
        }];
      })
    : [];
  return {
    pityEpic: sanitizeCounterRecord(value.pityEpic),
    pityLegend: sanitizeCounterRecord(value.pityLegend),
    totalRolls: finiteInteger(value.totalRolls, 0, 0, 1_000_000_000),
    history,
  };
}

/** Validates, migrates, and deterministically normalizes V2/V3 save payloads into SaveDataV3. */
export function sanitizeSaveData(value: unknown): SaveDataV3 | null {
  if (!isRecord(value) || (value.version !== 2 && value.version !== 3)) return null;
  if (typeof value.classId !== "string" || !VALID_CLASSES.has(value.classId as SaveDataV2["classId"])) return null;
  if (!isRecord(value.player)) return null;

  const player = value.player;
  const legacyTown = WAYPOINTS.find((waypoint) => waypoint.id === "wp_town");
  const townX = legacyTown ? legacyTown.tx * TILE_SIZE + 8 : 80 * TILE_SIZE + 8;
  const townY = legacyTown ? legacyTown.ty * TILE_SIZE + 8 : 82 * TILE_SIZE + 8;
  const usedUids = new Set<string>();
  const equipment: Partial<Record<EquipSlot, ItemInstance>> = {};
  if (isRecord(value.equipment)) {
    for (const [idx, slot] of VALID_SLOTS.entries()) {
      const item = sanitizeItem(value.equipment[slot], 1000 + idx, usedUids, "eq", slot);
      if (item) equipment[slot] = item;
    }
    if (!equipment.accessory) {
      for (const [idx, legacySlot] of (["ring", "chip"] as const).entries()) {
        const item = sanitizeItem(value.equipment[legacySlot], 1010 + idx, usedUids, "eq", "accessory");
        if (item) {
          equipment.accessory = item;
          break;
        }
      }
    }
  }
  const bag = sanitizeItemList(value.bag, usedUids, "bag");
  const stash = sanitizeItemList(value.stash, usedUids, "stash");
  const rawStats = isRecord(value.stats) ? value.stats : {};
  const autoSellRaw = isRecord(value.autoSell) ? value.autoSell : {};
  const autoSellMode =
    typeof autoSellRaw.maxRarity === "string" && VALID_AUTO_SELL_MODES.includes(autoSellRaw.maxRarity as AutoSellMode)
      ? autoSellRaw.maxRarity as AutoSellMode
      : "off";
  const allocatedRaw = isRecord(player.allocatedStats) ? player.allocatedStats : {};
  const respawn = typeof player.respawnWaypointId === "string" &&
    SAFE_ID_PATTERN.test(player.respawnWaypointId)
      ? player.respawnWaypointId
      : "wp_town";
  const progressionRaw = isRecord(value.progression) ? value.progression : {};
  const selectedCosmetic = (raw: unknown, fallback: string) =>
    typeof raw === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(raw) ? raw : fallback;
  const savedAt = finiteInteger(value.savedAt, 0, 0, MAX_TIMESTAMP_MS);
  const backpackTier = finiteInteger(value.backpackTier, 0, 0, 4);
  const bagCapacity = finiteInteger(value.bagCapacity, 40 + backpackTier * 10, 40, 80);

  let mapId: MapId = "town";
  let relocateToTown = value.version === 2;
  if (value.version !== 2) {
    if (value.mapId === undefined) {
      mapId = getBiomeAtTile(
        Math.floor(finiteNumber(player.x, 0, -100_000, 100_000) / TILE_SIZE),
        Math.floor(finiteNumber(player.y, 0, -100_000, 100_000) / TILE_SIZE)
      );
    } else if (isMapId(value.mapId)) {
      mapId = value.mapId;
    } else {
      mapId = "town";
      relocateToTown = true;
    }
  }

  const rawXValid = typeof player.x === "number" && Number.isFinite(player.x);
  const rawYValid = typeof player.y === "number" && Number.isFinite(player.y);
  const playerX = relocateToTown
    ? townX
    : mapId === "town" && (!rawXValid || (player.x as number) < 0)
      ? townX
      : finiteNumber(player.x, 0, -100_000, 100_000);
  const playerY = relocateToTown
    ? townY
    : mapId === "town" && (!rawYValid || (player.y as number) < 0)
      ? townY
      : finiteNumber(player.y, 0, -100_000, 100_000);

  const discoveredMapIds = cleanIdList(value.discoveredMapIds).filter(isMapId);
  if (!discoveredMapIds.includes("town")) {
    discoveredMapIds.unshift("town");
  }
  const hasUnlockedPortalIds = Array.isArray(value.unlockedPortalIds);
  const unlockedPortalIds = hasUnlockedPortalIds ? cleanIdList(value.unlockedPortalIds) : undefined;
  const hasDungeonChallengeTier =
    typeof value.dungeonChallengeTier === "number" && Number.isFinite(value.dungeonChallengeTier);
  const dungeonChallengeTier = hasDungeonChallengeTier
    ? Math.max(1, Math.min(3, Math.floor(value.dungeonChallengeTier as number)))
    : undefined;
  const gachaState = sanitizeGachaState(value.gachaState);
  const playerGender: HeroGender = player.gender === "female" ? "female" : "male";
  const rawChar = isRecord(value.character) ? value.character : null;
  const legacyRawName =
    typeof player.name === "string" ? player.name.normalize("NFC").trim().slice(0, 64) : "";
  let character: SavedCharacterMeta;
  if (rawChar) {
    const appGender: HeroGender =
      isRecord(rawChar.appearance) && rawChar.appearance.gender === "female" ? "female" : playerGender;
    const rawCharName =
      typeof rawChar.name === "string" ? rawChar.name.normalize("NFC").trim().slice(0, 64) : "";
    const charNameLocked = rawChar.nameLocked === true && rawCharName.length >= 2;
    character = {
      name: rawCharName,
      nameLocked: charNameLocked,
      nameChangeCount: finiteInteger(rawChar.nameChangeCount, 0, 0, 100_000),
      classId: value.classId as SaveDataV2["classId"],
      appearance: { gender: appGender },
      createdAt: finiteInteger(rawChar.createdAt, savedAt, 0, MAX_TIMESTAMP_MS),
      updatedAt: finiteInteger(rawChar.updatedAt, savedAt, 0, MAX_TIMESTAMP_MS),
    };
  } else {
    const isNameless =
      !legacyRawName || legacyRawName === DEFAULT_HERO_NAME || legacyRawName === "Anh Hùng";
    character = {
      name: isNameless ? "" : legacyRawName,
      nameLocked: !isNameless,
      nameChangeCount: 0,
      classId: value.classId as SaveDataV2["classId"],
      appearance: { gender: playerGender },
      createdAt: savedAt,
      updatedAt: savedAt,
    };
  }
  const accountId =
    typeof value.accountId === "string" && value.accountId.trim()
      ? value.accountId.trim().slice(0, 128)
      : undefined;
  const equippedAbilityId =
    typeof value.equippedAbilityId === "string" && value.equippedAbilityId in WEAPON_SKILLS
      ? (value.equippedAbilityId as WeaponSkillId)
      : undefined;
  const friendIds = Array.isArray(value.friendIds)
    ? cleanIdList(value.friendIds).slice(0, 50)
    : undefined;

  return {
    version: 3,
    schemaVersion: 3,
    ...(accountId ? { accountId } : {}),
    savedAt,
    mapId,
    classId: value.classId as SaveDataV2["classId"],
    character,
    player: {
      ...(typeof player.name === "string" ? { name: player.name.trim().slice(0, 64) } : {}),
      gender: character.appearance.gender,
      x: playerX,
      y: playerY,
      hp: finiteNumber(player.hp, 100, 1, 1_000_000),
      level: finiteInteger(player.level, 1, 1, 100),
      xp: finiteNumber(player.xp, 0, 0, 1_000_000_000),
      xpNext: finiteNumber(player.xpNext, 100, 1, 1_000_000_000),
      gold: finiteInteger(player.gold, 0, 0, 1_000_000_000),
      overdrive: finiteNumber(player.overdrive, 0, 0, 100),
      statPoints: finiteInteger(player.statPoints, 0, 0, 100_000),
      allocatedStats: {
        str: finiteInteger(allocatedRaw.str, 0, 0, 100_000),
        vit: finiteInteger(allocatedRaw.vit, 0, 0, 100_000),
        agi: finiteInteger(allocatedRaw.agi, 0, 0, 100_000),
        crt: finiteInteger(allocatedRaw.crt, 0, 0, 100_000),
      },
      respawnWaypointId: relocateToTown ? "wp_town" : respawn,
    },
    equipment,
    bag,
    bagCapacity,
    backpackTier,
    stash,
    autoSell: {
      maxRarity: autoSellMode,
      includeOffClass: autoSellRaw.includeOffClass === true,
    },
    unlockedWaypoints: cleanIdList(value.unlockedWaypoints),
    openedChests: cleanIdList(value.openedChests),
    openedChestsByMap: sanitizeMapIdListRecord(value.openedChestsByMap),
    unlockedMapWaypointsByMap: sanitizeMapIdListRecord(value.unlockedMapWaypointsByMap),
    discoveredMapIds,
    ...(unlockedPortalIds !== undefined ? { unlockedPortalIds } : {}),
    ...(dungeonChallengeTier !== undefined ? { dungeonChallengeTier } : {}),
    ...(equippedAbilityId !== undefined ? { equippedAbilityId } : {}),
    ...(friendIds !== undefined ? { friendIds } : {}),
    discoveredLore: cleanIdList(value.discoveredLore),
    unlockedHiddenItems: cleanIdList(value.unlockedHiddenItems),
    unlockedHiddenRecipes: cleanIdList(value.unlockedHiddenRecipes),
    defeatedBossIds: cleanIdList(value.defeatedBossIds),
    seenCutscenes: cleanIdList(value.seenCutscenes),
    tutorialCompleted: value.tutorialCompleted === true,
    ...(gachaState ? { gachaState } : {}),
    progression: (() => {
      const sanitizedProfile = sanitizePlayerProfile(progressionRaw.profile);
      const sanitizedUnlocked = sanitizeUnlockedAchievements(progressionRaw.unlockedAchievements);
      const sanitizedCounters = sanitizeAchievementCounters(progressionRaw.achievementCounters);
      return {
        completedTrials: cleanIdList(progressionRaw.completedTrials),
        chronicleEntries: cleanIdList(progressionRaw.chronicleEntries),
        selectedTitle: selectedCosmetic(progressionRaw.selectedTitle, "wanderer"),
        selectedAura: selectedCosmetic(progressionRaw.selectedAura, "none"),
        ...(!isDefaultPlayerProfile(sanitizedProfile) ? { profile: sanitizedProfile } : {}),
        ...(sanitizedUnlocked.length > 0 ? { unlockedAchievements: sanitizedUnlocked } : {}),
        ...(Object.keys(sanitizedCounters).length > 0 ? { achievementCounters: sanitizedCounters } : {}),
      };
    })(),
    quests: sanitizeQuestState(value.quests),
    stats: {
      kills: finiteInteger(rawStats.kills, 0, 0, 1_000_000_000),
      mined: finiteInteger(rawStats.mined, 0, 0, 1_000_000_000),
      chestsOpened: finiteInteger(rawStats.chestsOpened, 0, 0, 1_000_000_000),
      bossesDefeated: finiteInteger(rawStats.bossesDefeated, 0, 0, 1_000_000_000),
      reactionsTriggered: finiteInteger(rawStats.reactionsTriggered, 0, 0, 1_000_000_000),
    },
  };
}

/** Idempotently migrates V2 or V3 save data to canonical SaveDataV3 (Town-relocated when V2 or invalid mapId). */
export function migrateSaveData(value: unknown): SaveDataV3 | null {
  return sanitizeSaveData(value);
}

export function migrateV2toV3(value: unknown): SaveDataV3 | null {
  if (!isRecord(value) || value.version !== 2) return null;
  return migrateSaveData(value);
}

export interface SaveSystemOptions {
  localStorage?: Storage | null;
  sessionStorage?: Storage | null;
}

export class SaveSystem {
  private readonly customLocalStorage?: Storage | null;
  private readonly customSessionStorage?: Storage | null;
  private accountScope: string | null = null;
  private guestSaveMemory: SaveDataV2 | null = null;
  private guestMemoryOnly = false;
  private guestRawSaveMemory: string | null = null;
  private guestBackupMemory: string | null = null;
  private guestHiddenMemory: string[] = [];
  private cloudProvider: CloudSaveProvider | null = null;
  private cloudVersion = 0;
  private cloudPending: SaveDataV2 | null = null;
  private cloudPendingKey = "";
  private cloudNextPending: SaveDataV2 | null = null;
  private cloudNextPendingKey = "";
  private cloudIsSyncing = false;
  private cloudInFlight: Promise<boolean> | null = null;
  private cloudEpoch = 0;
  private cloudImportKey = "";
  private cloudRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private cloudRetryCount = 0;
  private cloudStatusListeners = new Set<(status: CloudSaveStatus) => void>();
  private storageWarningListeners = new Set<(message: string) => void>();
  cloudSyncStatus: CloudSaveStatus = "idle";
  lastCorruptBackupKey: string | null = null;

  constructor(options: SaveSystemOptions = {}) {
    this.customLocalStorage = options.localStorage;
    this.customSessionStorage = options.sessionStorage;
  }

  onStorageWarning(listener: (message: string) => void): () => void {
    this.storageWarningListeners.add(listener);
    return () => this.storageWarningListeners.delete(listener);
  }

  private emitStorageWarning(message: string): void {
    for (const listener of this.storageWarningListeners) {
      listener(message);
    }
  }

  setAccountScope(username: string | null) {
    const nextScope = username?.trim().toLowerCase() || null;
    if (nextScope === this.accountScope) return;
    this.accountScope = nextScope;
    this.cloudEpoch += 1;
    this.cloudVersion = 0;
    this.cloudPending = null;
    this.cloudPendingKey = "";
    this.cloudNextPending = null;
    this.cloudNextPendingKey = "";
    this.cloudIsSyncing = false;
    this.cloudInFlight = null;
    this.cloudImportKey = "";
    this.cloudRetryCount = 0;
    if (this.cloudRetryTimer !== null) clearTimeout(this.cloudRetryTimer);
    this.cloudRetryTimer = null;
    this.setCloudStatus(this.cloudProvider && nextScope ? "saved" : "idle");
  }

  getAccountScope(): string | null {
    return this.accountScope;
  }

  get isGuestMode(): boolean {
    return this.accountScope === null;
  }

  get hasCloudSave(): boolean {
    return this.cloudVersion > 0;
  }

  getCloudVersion(): number {
    return this.cloudVersion;
  }

  hasPendingCloudSave(): boolean {
    if (this.isGuestMode || !this.cloudProvider) return false;
    return (
      this.cloudRetryTimer !== null ||
      this.cloudPending !== null ||
      this.cloudNextPending !== null ||
      this.cloudInFlight !== null ||
      this.cloudIsSyncing ||
      this.cloudSyncStatus === "pending" ||
      this.cloudSyncStatus === "syncing"
    );
  }

  hasPendingCloudSync(): boolean {
    return this.hasPendingCloudSave();
  }

  setCloudProvider(provider: CloudSaveProvider | null) {
    this.cloudProvider = provider;
    this.cloudEpoch += 1;
    this.cloudVersion = 0;
    this.cloudPending = null;
    this.cloudPendingKey = "";
    this.cloudNextPending = null;
    this.cloudNextPendingKey = "";
    this.cloudIsSyncing = false;
    this.cloudInFlight = null;
    if (this.cloudRetryTimer !== null) clearTimeout(this.cloudRetryTimer);
    this.cloudRetryTimer = null;
    this.setCloudStatus(provider && !this.isGuestMode ? "saved" : "idle");
  }

  onCloudStatusChange(listener: (status: CloudSaveStatus) => void): () => void {
    this.cloudStatusListeners.add(listener);
    listener(this.cloudSyncStatus);
    return () => this.cloudStatusListeners.delete(listener);
  }

  private setCloudStatus(status: CloudSaveStatus) {
    this.cloudSyncStatus = status;
    for (const listener of this.cloudStatusListeners) listener(status);
  }

  private scopedKey(base: string): string {
    if (this.accountScope) {
      return base === SAVE_KEY
        ? `${ACCOUNT_SAVE_PREFIX}${this.accountScope}`
        : `${base}:account:${encodeURIComponent(this.accountScope)}`;
    }
    return base === SAVE_KEY ? GUEST_SAVE_KEY : GUEST_HIDDEN_UNLOCKS_KEY;
  }

  private resolveLocalStorage(): Storage | null {
    if (this.customLocalStorage !== undefined) return this.customLocalStorage;
    try {
      if (typeof globalThis !== "undefined" && "localStorage" in globalThis && globalThis.localStorage) {
        return globalThis.localStorage;
      }
      return typeof localStorage !== "undefined" ? localStorage : null;
    } catch {
      return null;
    }
  }

  private resolveSessionStorage(): Storage | null {
    if (this.customSessionStorage !== undefined) return this.customSessionStorage;
    try {
      if (typeof globalThis !== "undefined" && "sessionStorage" in globalThis && globalThis.sessionStorage) {
        return globalThis.sessionStorage;
      }
      return typeof sessionStorage !== "undefined" ? sessionStorage : null;
    } catch {
      return null;
    }
  }

  private getStorage(): Storage | null {
    return this.accountScope ? this.resolveLocalStorage() : this.resolveSessionStorage();
  }

  private backupKey(): string {
    return this.accountScope
      ? `${ACCOUNT_SAVE_BACKUP_PREFIX}${this.accountScope}`
      : GUEST_SAVE_BACKUP_KEY;
  }

  private readScopedValue(base: string): string | null {
    return this.readScopedValueWithSource(base)?.raw ?? null;
  }

  private readScopedValueWithSource(base: string): { raw: string; fromLegacyAccountKey: boolean } | null {
    const store = this.getStorage();
    if (!store) return null;
    try {
      const current = store.getItem(this.scopedKey(base));
      if (current !== null) return { raw: current, fromLegacyAccountKey: false };
      if (!this.accountScope) return null;
      const legacyKey = `${base}:account:${encodeURIComponent(this.accountScope)}`;
      const legacy = store.getItem(legacyKey);
      return legacy !== null ? { raw: legacy, fromLegacyAccountKey: true } : null;
    } catch {
      return null;
    }
  }

  /** Returns true when a pre-migration backup snapshot exists for the active account/guest scope. */
  hasMigrationBackup(): boolean {
    const backup = this.getMigrationBackup();
    return typeof backup === "string" && backup.length > 0;
  }

  /** Returns the raw pre-migration JSON snapshot for the active scope, or null if absent. */
  getMigrationBackup(): string | null {
    const store = this.getStorage();
    if (store) {
      try {
        const stored = store.getItem(this.backupKey());
        if (stored !== null) return stored;
      } catch {
        // Fall through to in-memory guest backup if storage read fails.
      }
    }
    return this.isGuestMode ? this.guestBackupMemory : null;
  }

  /** Removes the pre-migration backup snapshot for the active scope. */
  clearMigrationBackup(): void {
    if (this.isGuestMode) {
      this.guestBackupMemory = null;
    }
    const store = this.getStorage();
    if (!store) return;
    try {
      store.removeItem(this.backupKey());
    } catch {
      // ignore storage failure
    }
  }

  private writeMigrationBackup(raw: string): void {
    if (this.hasMigrationBackup()) return;
    if (this.isGuestMode) {
      this.guestBackupMemory = raw;
    }
    const store = this.getStorage();
    if (!store) return;
    try {
      store.setItem(this.backupKey(), raw);
    } catch {
      // Keep guestBackupMemory in guest mode if storage write fails.
    }
  }

  /**
   * Restores the backed-up raw pre-migration JSON back into storage/guest state
   * without re-migrating until the next load(), and clears the backup snapshot.
   */
  rollbackMigration(): boolean {
    const backupRaw = this.getMigrationBackup();
    if (!backupRaw) return false;
    const store = this.getStorage();
    if (this.isGuestMode) {
      this.guestSaveMemory = null;
      this.guestMemoryOnly = false;
      this.guestRawSaveMemory = backupRaw;
      try {
        store?.setItem(this.scopedKey(SAVE_KEY), backupRaw);
      } catch {
        // Keep guestRawSaveMemory as in-memory rollback state.
      }
      this.clearMigrationBackup();
      return true;
    }
    if (!store) return false;
    try {
      store.setItem(this.scopedKey(SAVE_KEY), backupRaw);
    } catch {
      return false;
    }
    this.clearMigrationBackup();
    return true;
  }

  loadHiddenUnlocks(): string[] {
    const raw = this.readScopedValue(HIDDEN_UNLOCKS_KEY);
    if (!raw) return this.isGuestMode ? [...this.guestHiddenMemory] : [];
    try {
      const parsed: unknown = JSON.parse(raw);
      const values = cleanIdList(parsed);
      if (this.isGuestMode) this.guestHiddenMemory = values;
      return values;
    } catch {
      return this.isGuestMode ? [...this.guestHiddenMemory] : [];
    }
  }

  saveHiddenUnlocks(ids: Iterable<string>): boolean {
    const unique = cleanIdList(Array.from(ids));
    if (this.isGuestMode) this.guestHiddenMemory = unique;
    const store = this.getStorage();
    if (!store) return this.isGuestMode;
    try {
      store.setItem(this.scopedKey(HIDDEN_UNLOCKS_KEY), JSON.stringify(unique));
      return true;
    } catch {
      return this.isGuestMode;
    }
  }

  clearHiddenUnlocks() {
    if (this.isGuestMode) this.guestHiddenMemory = [];
    const store = this.getStorage();
    if (!store) return;
    try {
      store.removeItem(this.scopedKey(HIDDEN_UNLOCKS_KEY));
      if (this.accountScope) {
        store.removeItem(`${HIDDEN_UNLOCKS_KEY}:account:${encodeURIComponent(this.accountScope)}`);
      }
    } catch {
      // ignore storage failure
    }
  }

  hasSave(): boolean {
    return this.load() !== null;
  }

  private preserveCorruptSaveRaw(raw: string): void {
    const store = this.getStorage();
    const corruptKey = `pixtel_corrupt_save_backup_${Date.now()}`;
    this.lastCorruptBackupKey = corruptKey;
    if (this.isGuestMode) {
      this.guestBackupMemory = raw;
      this.guestSaveMemory = null;
      this.guestRawSaveMemory = null;
    }
    if (store) {
      try {
        store.setItem(corruptKey, raw);
      } catch {
        // Best-effort backup; still clear corrupt primary key below
      }
      try {
        store.removeItem(this.scopedKey(SAVE_KEY));
      } catch {
        // ignore storage cleanup error
      }
    }
    this.emitStorageWarning(VI.errors.CORRUPT_SAVE);
  }

  hasUnlockedLegacyName(): boolean {
    const loaded = this.load();
    return Boolean(loaded?.character && !loaded.character.nameLocked);
  }

  migrateLegacyUnscopedSaveToActiveScope(): SaveDataV3 | null {
    if (!this.accountScope) return null;
    const existing = this.load();
    if (existing) return sanitizeSaveData(existing);
    const store = this.getStorage();
    if (!store) return null;
    for (const legacyKey of [SAVE_KEY, "pixtel_openworld_save_v2", "pixtel_save_v2"]) {
      let raw: string | null = null;
      try {
        raw = store.getItem(legacyKey);
      } catch {
        raw = null;
      }
      if (!raw) continue;
      try {
        const cleaned = sanitizeSaveData(JSON.parse(raw));
        if (!cleaned) continue;
        this.writeMigrationBackup(raw);
        this.save(cleaned);
        return cleaned;
      } catch {
        // Ignore broken legacy key
      }
    }
    return null;
  }

  migrateAccountScopeData(fromScope: string, toScope: string, canonicalAccountId?: string): boolean {
    const cleanFrom = fromScope.trim().toLowerCase();
    const cleanTo = toScope.trim().toLowerCase();
    if (!cleanFrom || !cleanTo || cleanFrom === cleanTo) return false;
    const store = this.resolveLocalStorage();
    if (!store) {
      this.setAccountScope(cleanTo);
      return false;
    }
    try {
      const fromSaveKey = `${ACCOUNT_SAVE_PREFIX}${cleanFrom}`;
      const toSaveKey = `${ACCOUNT_SAVE_PREFIX}${cleanTo}`;
      const fromRaw = store.getItem(fromSaveKey);
      const toExisting = store.getItem(toSaveKey);
      let migrated = false;
      if (fromRaw && !toExisting) {
        const cleaned = sanitizeSaveData(JSON.parse(fromRaw));
        if (cleaned) {
          store.setItem(
            toSaveKey,
            JSON.stringify({ ...cleaned, accountId: canonicalAccountId ?? toScope.trim() })
          );
          migrated = true;
        }
      }
      const fromHiddenKey = `${HIDDEN_UNLOCKS_KEY}:account:${encodeURIComponent(cleanFrom)}`;
      const toHiddenKey = `${HIDDEN_UNLOCKS_KEY}:account:${encodeURIComponent(cleanTo)}`;
      const fromHidden = store.getItem(fromHiddenKey);
      if (fromHidden && !store.getItem(toHiddenKey)) {
        store.setItem(toHiddenKey, fromHidden);
      }
      this.setAccountScope(cleanTo);
      return migrated;
    } catch {
      this.setAccountScope(cleanTo);
      return false;
    }
  }

  load(): SaveDataV2 | null {
    if (this.isGuestMode && this.guestMemoryOnly && this.guestSaveMemory) {
      return this.guestSaveMemory;
    }
    let raw: string | null = null;
    let fromLegacyAccountKey = false;
    if (this.isGuestMode && this.guestRawSaveMemory !== null) {
      raw = this.guestRawSaveMemory;
      this.guestRawSaveMemory = null;
    } else {
      const source = this.readScopedValueWithSource(SAVE_KEY);
      if (source) {
        raw = source.raw;
        fromLegacyAccountKey = source.fromLegacyAccountKey;
      } else if (this.isGuestMode && this.guestSaveMemory) {
        return this.guestSaveMemory;
      }
    }
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      const cleaned = sanitizeSaveData(parsed);
      if (!cleaned) {
        this.preserveCorruptSaveRaw(raw);
        return null;
      }
      const needsMigrationBackup =
        fromLegacyAccountKey ||
        (isRecord(parsed) && parsed.version === 2) ||
        (isRecord(parsed) && !isRecord(parsed.character)) ||
        (isRecord(parsed) && parsed.version === 3 && parsed.mapId !== undefined && !isMapId(parsed.mapId));
      if (needsMigrationBackup) {
        this.writeMigrationBackup(raw);
      }
      const serialized = JSON.stringify(cleaned);
      if (this.isGuestMode) {
        this.guestSaveMemory = cleaned;
        this.guestRawSaveMemory = null;
      }
      if (needsMigrationBackup || !this.isGuestMode) {
        const storage = this.getStorage();
        try {
          storage?.setItem(this.scopedKey(SAVE_KEY), serialized);
        } catch {
          // Keep the valid legacy save readable if migration cannot be written.
        }
      }
      return cleaned;
    } catch {
      this.preserveCorruptSaveRaw(raw);
      return null;
    }
  }

  save(data: SaveDataV2): boolean {
    const cleaned = sanitizeSaveData(data);
    if (!cleaned) return false;
    if (this.isGuestMode) {
      this.guestSaveMemory = cleaned;
      this.guestRawSaveMemory = null;
    }
    const store = this.getStorage();
    if (!store) {
      if (this.isGuestMode) this.guestMemoryOnly = true;
      this.emitStorageWarning(VI.errors.STORAGE_FULL);
      if (!this.isGuestMode && this.cloudProvider) this.queueCloudSave(cleaned);
      return this.isGuestMode;
    }
    try {
      store.setItem(this.scopedKey(SAVE_KEY), JSON.stringify(cleaned));
      if (this.isGuestMode) this.guestMemoryOnly = false;
      if (!this.isGuestMode && this.cloudProvider) this.queueCloudSave(cleaned);
      return true;
    } catch {
      if (this.isGuestMode) this.guestMemoryOnly = true;
      this.emitStorageWarning(VI.errors.STORAGE_FULL);
      if (!this.isGuestMode && this.cloudProvider) this.queueCloudSave(cleaned);
      return this.isGuestMode;
    }
  }

  async restoreCloudSave(): Promise<CloudRestoreResult> {
    if (this.isGuestMode || !this.cloudProvider) {
      throw new Error("Cloud save chỉ khả dụng sau khi đăng nhập.");
    }
    this.setCloudStatus("syncing");
    try {
      const remote = await this.cloudProvider.fetchSave();
      this.cloudVersion = remote.version;
      const local = this.load();
      if (remote.save && (!local || remote.save.savedAt >= local.savedAt)) {
        this.writeLocalSave(remote.save);
        this.setCloudStatus("saved");
        return "cloud";
      }
      if (local) {
        this.setCloudStatus("conflict");
        return "local-needs-import";
      }
      this.setCloudStatus("saved");
      return remote.save ? "cloud" : "empty";
    } catch (error) {
      this.setCloudStatus(isSessionExpiredSaveError(error) ? "session_expired" : "offline");
      throw error;
    }
  }

  hasGuestProgress(): boolean {
    if (this.guestSaveMemory || this.guestHiddenMemory.length > 0) return true;
    try {
      return Boolean(
        sessionStorage.getItem(GUEST_SAVE_KEY) ||
        sessionStorage.getItem(GUEST_HIDDEN_UNLOCKS_KEY)
      );
    } catch {
      return false;
    }
  }

  promoteGuestToAccount(username: string): boolean {
    const scope = username.trim().toLowerCase();
    if (!scope) return false;
    let guestSave: SaveDataV2 | null = this.guestSaveMemory;
    if (!guestSave) {
      try {
        const raw = sessionStorage.getItem(GUEST_SAVE_KEY);
        if (raw) guestSave = sanitizeSaveData(JSON.parse(raw));
      } catch {
        guestSave = null;
      }
    }
    let guestUnlocks = [...this.guestHiddenMemory];
    if (guestUnlocks.length === 0) {
      try {
        const rawUnlocks = sessionStorage.getItem(GUEST_HIDDEN_UNLOCKS_KEY);
        if (rawUnlocks) guestUnlocks = cleanIdList(JSON.parse(rawUnlocks));
      } catch {
        guestUnlocks = [];
      }
    }
    if (!guestSave && guestUnlocks.length === 0) return false;

    this.setAccountScope(scope);
    let migrated = false;
    if (guestSave && !this.load()) {
      const upgraded = sanitizeSaveData({
        ...guestSave,
        player: { ...guestSave.player, name: username.trim().slice(0, MAX_PLAYER_NAME_LENGTH) },
      });
      if (upgraded) {
        this.writeLocalSave(upgraded);
        migrated = true;
      }
    }
    if (guestUnlocks.length > 0) {
      const merged = new Set([...this.loadHiddenUnlocks(), ...guestUnlocks]);
      this.saveHiddenUnlocks(merged);
      migrated = true;
    }

    this.guestSaveMemory = null;
    this.guestHiddenMemory = [];
    try {
      sessionStorage.removeItem(GUEST_SAVE_KEY);
      sessionStorage.removeItem(GUEST_HIDDEN_UNLOCKS_KEY);
    } catch {
      // ignore storage cleanup errors
    }
    return migrated;
  }

  async importLocalSave(): Promise<void> {
    if (this.isGuestMode || !this.cloudProvider) {
      throw new Error("Cloud save chỉ khả dụng sau khi đăng nhập.");
    }
    const local = this.load();
    if (!local) throw new Error("Không tìm thấy save local để nhập.");
    this.setCloudStatus("syncing");
    try {
      const startEpoch = this.cloudEpoch;
      const remote = await this.cloudProvider.importLocalSave(
        local,
        this.cloudVersion,
        this.cloudImportKey || (this.cloudImportKey = this.createIdempotencyKey())
      );
      if (this.cloudEpoch !== startEpoch) return;
      this.cloudEpoch += 1;
      this.cloudVersion = remote.version;
      this.cloudImportKey = "";
      this.cloudPending = null;
      this.cloudPendingKey = "";
      this.cloudNextPending = null;
      this.cloudNextPendingKey = "";
      this.cloudIsSyncing = false;
      this.cloudInFlight = null;
      if (this.cloudRetryTimer !== null) clearTimeout(this.cloudRetryTimer);
      this.cloudRetryTimer = null;
      this.setCloudStatus("saved");
    } catch (error) {
      this.setCloudStatus(error instanceof Error && "status" in error && error.status === 409 ? "conflict" : "error");
      throw error;
    }
  }

  /**
   * Adopts a server-authoritative save returned by a transactional backend operation
   * (such as Mailbox reward claiming) so local storage and cloudVersion stay synchronized.
   */
  acceptServerSave(save: SaveDataV2, version: number): SaveDataV2 | null {
    const cleaned = sanitizeSaveData(save);
    if (!cleaned) return null;
    this.cloudEpoch += 1;
    this.cloudVersion = Math.max(this.cloudVersion, version);
    this.cloudPending = null;
    this.cloudPendingKey = "";
    this.cloudNextPending = null;
    this.cloudNextPendingKey = "";
    this.cloudIsSyncing = false;
    this.cloudInFlight = null;
    if (this.cloudRetryTimer !== null) clearTimeout(this.cloudRetryTimer);
    this.cloudRetryTimer = null;
    this.writeLocalSave(cleaned);
    this.setCloudStatus("saved");
    return cleaned;
  }

  /**
   * Applies an authoritative save snapshot pushed by server-side mutations
   * (Trade Escrow lock/settle/refund, Guild create/vault) so cloudVersion advances
   * and stale debounced local cloud writes cannot cause 409 Conflict.
   */
  applyAuthoritativeSave(save: SaveDataV2 | SaveDataV3, version: number): SaveDataV3 | null {
    const cleaned = sanitizeSaveData(save);
    if (!cleaned) return null;
    this.cloudEpoch += 1;
    if (typeof version === "number" && Number.isFinite(version) && version >= 0) {
      this.cloudVersion = Math.floor(version);
    }
    this.cloudPending = null;
    this.cloudPendingKey = "";
    this.cloudNextPending = null;
    this.cloudNextPendingKey = "";
    this.cloudIsSyncing = false;
    this.cloudInFlight = null;
    this.cloudRetryCount = 0;
    if (this.cloudRetryTimer !== null) clearTimeout(this.cloudRetryTimer);
    this.cloudRetryTimer = null;

    if (this.isGuestMode) {
      this.guestSaveMemory = cleaned;
      this.guestMemoryOnly = !this.getStorage();
      this.guestRawSaveMemory = null;
    }
    const store = this.getStorage();
    if (store) {
      try {
        store.setItem(this.scopedKey(SAVE_KEY), JSON.stringify(cleaned));
      } catch {
        // Keep in-memory state updated even if browser quota is full.
      }
    }
    this.setCloudStatus(!this.isGuestMode && this.cloudProvider ? "saved" : "idle");
    return cleaned;
  }

  async flushCloudSave(): Promise<boolean> {
    if (this.isGuestMode || !this.cloudProvider) return false;
    if (this.cloudInFlight) {
      return this.cloudInFlight;
    }

    const epochAtStart = this.cloudEpoch;
    const providerAtStart = this.cloudProvider;

    const run = (async (): Promise<boolean> => {
      if (this.cloudRetryTimer !== null) {
        clearTimeout(this.cloudRetryTimer);
        this.cloudRetryTimer = null;
      }
      if (!this.cloudPending && this.cloudNextPending) {
        this.promoteQueuedCloudSave();
      }

      if (!this.cloudPending) {
        if (
          this.cloudSyncStatus === "offline" ||
          this.cloudSyncStatus === "conflict" ||
          this.cloudSyncStatus === "error" ||
          this.cloudSyncStatus === "session_expired"
        ) {
          return false;
        }
        if (this.cloudSyncStatus === "pending" || this.cloudSyncStatus === "syncing") {
          this.setCloudStatus("saved");
        }
        return true;
      }

      this.cloudIsSyncing = true;
      try {
        while (this.cloudPending || this.cloudNextPending || this.cloudRetryTimer !== null) {
          if (this.cloudRetryTimer !== null) {
            clearTimeout(this.cloudRetryTimer);
            this.cloudRetryTimer = null;
          }
          if (!this.cloudPending && this.cloudNextPending) {
            this.promoteQueuedCloudSave();
          }
          const pending = this.cloudPending;
          if (!pending) break;
          if (
            this.isGuestMode ||
            this.cloudEpoch !== epochAtStart ||
            this.cloudProvider !== providerAtStart
          ) {
            return false;
          }

          const idempotencyKey = this.cloudPendingKey;
          this.setCloudStatus("syncing");
          try {
            const remote = await providerAtStart.putSave(pending, this.cloudVersion, idempotencyKey);
            if (this.cloudEpoch !== epochAtStart || this.cloudProvider !== providerAtStart) {
              return false;
            }
            this.cloudVersion = remote.version;
            if (this.cloudPendingKey === idempotencyKey) {
              this.cloudPending = null;
              this.cloudPendingKey = "";
            }
            this.cloudRetryCount = 0;
            this.promoteQueuedCloudSave();
          } catch (error) {
            if (this.cloudEpoch !== epochAtStart || this.cloudProvider !== providerAtStart) {
              return false;
            }
            const status = error instanceof Error && "status" in error && typeof error.status === "number"
              ? error.status
              : 0;
            const sessionExpired = isSessionExpiredSaveError(error);
            const isConflict = status === 409 && !sessionExpired;
            if (sessionExpired) {
              this.cloudPending = null;
              this.cloudPendingKey = "";
              this.cloudNextPending = null;
              this.cloudNextPendingKey = "";
              this.setCloudStatus("session_expired");
            } else {
              this.setCloudStatus(isConflict ? "conflict" : "offline");
              if (!isConflict) this.scheduleCloudRetry();
            }
            throw error;
          }
        }
        this.setCloudStatus("saved");
        return true;
      } finally {
        if (this.cloudEpoch === epochAtStart) {
          this.cloudIsSyncing = false;
        }
      }
    })();

    this.cloudInFlight = run;
    try {
      return await run;
    } finally {
      if (this.cloudInFlight === run) {
        this.cloudInFlight = null;
      }
    }
  }

  private queueCloudSave(save: SaveDataV2) {
    if (this.isGuestMode || !this.cloudProvider) return;
    if (this.cloudIsSyncing) {
      this.cloudNextPending = save;
      this.cloudNextPendingKey = this.createIdempotencyKey();
      return;
    }
    this.cloudPending = save;
    this.cloudPendingKey = this.createIdempotencyKey();
    this.cloudRetryCount = 0;
    if (this.cloudRetryTimer !== null) clearTimeout(this.cloudRetryTimer);
    this.setCloudStatus("pending");
    this.cloudRetryTimer = setTimeout(() => {
      this.cloudRetryTimer = null;
      void this.flushCloudSave().catch((error: unknown) => {
        console.warn("Cloud save sync failed; retry is scheduled.", error);
      });
    }, 1_500);
  }

  private scheduleCloudRetry() {
    if (this.cloudRetryTimer !== null || !this.cloudPending) return;
    const baseDelay = Math.min(30_000, 1_000 * 2 ** Math.min(this.cloudRetryCount, 5));
    const delay = baseDelay + Math.floor(Math.random() * Math.min(baseDelay, 1_000));
    this.cloudRetryCount += 1;
    this.cloudRetryTimer = setTimeout(() => {
      this.cloudRetryTimer = null;
      void this.flushCloudSave().catch((error: unknown) => {
        console.warn("Cloud save retry failed; another retry is scheduled.", error);
      });
    }, delay);
  }

  private promoteQueuedCloudSave() {
    if (!this.cloudNextPending) return;
    this.cloudPending = this.cloudNextPending;
    this.cloudPendingKey = this.cloudNextPendingKey;
    this.cloudNextPending = null;
    this.cloudNextPendingKey = "";
    this.cloudRetryCount = 0;
  }

  private createIdempotencyKey(): string {
    return crypto.randomUUID();
  }

  private writeLocalSave(save: SaveDataV2) {
    const cleaned = sanitizeSaveData(save);
    if (!cleaned) throw new Error("Save cloud không vượt qua bước kiểm tra dữ liệu.");
    if (this.isGuestMode) {
      this.guestSaveMemory = cleaned;
      this.guestMemoryOnly = false;
      this.guestRawSaveMemory = null;
      return;
    }
    const storage = this.getStorage();
    if (!storage) throw new Error("Không thể lưu save cloud vào bộ nhớ trình duyệt.");
    storage.setItem(this.scopedKey(SAVE_KEY), JSON.stringify(cleaned));
  }

  clear() {
    if (this.isGuestMode) {
      this.guestSaveMemory = null;
      this.guestMemoryOnly = false;
      this.guestRawSaveMemory = null;
    }
    this.clearMigrationBackup();
    const store = this.getStorage();
    if (!store) return;
    try {
      store.removeItem(this.scopedKey(SAVE_KEY));
      if (this.accountScope) {
        store.removeItem(`${SAVE_KEY}:account:${encodeURIComponent(this.accountScope)}`);
      }
    } catch {
      // ignore storage failure
    }
  }
}

function isSessionExpiredSaveError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const status = "status" in error ? error.status : undefined;
  const code = "code" in error ? error.code : undefined;
  return status === 401 || (status === 409 && code === "SESSION_SUPERSEDED");
}

export type CloudSaveStatus =
  | "idle"
  | "pending"
  | "syncing"
  | "saved"
  | "offline"
  | "conflict"
  | "error"
  | "session_expired";
export type CloudSyncStatus = CloudSaveStatus;
export type CloudRestoreResult = "cloud" | "local-needs-import" | "empty";

export interface PortableSaveBundleV1 {
  format: "pixtel-portable-save-v1";
  exportedAt: string;
  entries: Record<string, string>;
}

const PORTABLE_SAVE_KEY_PREFIX = "pixtel_";

function isPortableSaveValueValid(key: string, raw: string): boolean {
  if (!key.startsWith(PORTABLE_SAVE_KEY_PREFIX) || UNSAFE_RECORD_KEYS.has(key) || key.length > 160) {
    return false;
  }
  if (raw.length > 128 * 1024) return false;
  if (key === SAVE_KEY || key.startsWith(`${SAVE_KEY}:account:`) || key.startsWith(ACCOUNT_SAVE_PREFIX)) {
    try {
      const parsed: unknown = JSON.parse(raw);
      return sanitizeSaveData(parsed) !== null;
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * Exports all valid `pixtel_*` browser storage entries into a JSON-serializable bundle
 * so players migrating between origins (e.g. legacy Pages -> pixtel.pages.dev) keep local saves.
 */
export function exportPortableSaveBundle(
  storage: Storage | null | undefined = typeof globalThis !== "undefined" && "localStorage" in globalThis
    ? (globalThis.localStorage as Storage)
    : null
): PortableSaveBundleV1 {
  const entries: Record<string, string> = {};
  if (storage) {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(PORTABLE_SAVE_KEY_PREFIX) || UNSAFE_RECORD_KEYS.has(key)) continue;
      const val = storage.getItem(key);
      if (typeof val === "string" && isPortableSaveValueValid(key, val)) {
        entries[key] = val;
      }
    }
  }
  return {
    format: "pixtel-portable-save-v1",
    exportedAt: new Date().toISOString(),
    entries,
  };
}

/**
 * Validates and imports a portable save bundle into the target origin's Storage without allowing
 * arbitrary keys or malformed SaveDataV2/V3 payloads.
 */
export function importPortableSaveBundle(
  rawBundle: string | PortableSaveBundleV1,
  storage: Storage | null | undefined = typeof globalThis !== "undefined" && "localStorage" in globalThis
    ? (globalThis.localStorage as Storage)
    : null
): { importedKeys: string[]; skippedKeys: string[] } {
  const importedKeys: string[] = [];
  const skippedKeys: string[] = [];
  if (!storage) return { importedKeys, skippedKeys };
  const parsed: unknown = typeof rawBundle === "string" ? JSON.parse(rawBundle) : rawBundle;
  if (!isRecord(parsed) || parsed.format !== "pixtel-portable-save-v1" || !isRecord(parsed.entries)) {
    throw new Error("Định dạng gói sao lưu PIXTEL không hợp lệ.");
  }
  for (const [key, rawVal] of Object.entries(parsed.entries)) {
    if (typeof rawVal !== "string" || !isPortableSaveValueValid(key, rawVal)) {
      skippedKeys.push(key);
      continue;
    }
    let toWrite = rawVal;
    if (key === SAVE_KEY || key.startsWith(`${SAVE_KEY}:account:`) || key.startsWith(ACCOUNT_SAVE_PREFIX)) {
      const sanitized = sanitizeSaveData(JSON.parse(rawVal));
      if (!sanitized) {
        skippedKeys.push(key);
        continue;
      }
      toWrite = JSON.stringify(sanitized);
    }
    storage.setItem(key, toWrite);
    importedKeys.push(key);
  }
  return { importedKeys, skippedKeys };
}
