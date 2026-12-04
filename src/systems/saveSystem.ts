import { CLASSES } from "../data/classes";
import { ITEMS } from "../data/items";
import { getBiomeAtTile, TILE_SIZE, WAYPOINTS } from "../data/worldConfig";
import type {
  AutoSellMode,
  EquipSlot,
  InfusableElement,
  ItemInstance,
  MapId,
  Rarity,
  SaveDataV2,
  SaveDataV3,
  StatBonus,
} from "../data/types";
import { MAP_CATALOG } from "../data/maps";
import type { CloudSaveProvider } from "../net/cloudSaveClient";

const SAVE_KEY = "pixtel_openworld_save_v3";
const HIDDEN_UNLOCKS_KEY = "pixtel_hidden_unlocks_v1";
const GUEST_SAVE_KEY = "pixtel_guest_save_v1";
const GUEST_HIDDEN_UNLOCKS_KEY = "pixtel_guest_hidden_unlocks_v1";
const ACCOUNT_SAVE_PREFIX = "pixtel_save_";
const MAX_SAVED_ITEMS = 80;
const MAX_LIST_SIZE = 5000;
const VALID_CLASSES = new Set(CLASSES.map((entry) => entry.id));
const VALID_SLOTS: readonly EquipSlot[] = ["weapon", "helmet", "armor", "boots", "accessory"];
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
];

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMapId(value: unknown): value is MapId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MAP_CATALOG, value);
}

function finiteNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function finiteInteger(value: unknown, fallback: number, min: number, max: number): number {
  return Math.round(finiteNumber(value, fallback, min, max));
}

function cleanIdList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const cleaned = value.filter(
    (entry): entry is string =>
      typeof entry === "string" && entry.length > 0 && entry.length <= 96 && /^[A-Za-z0-9:_-]+$/.test(entry)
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
      result[key] = Math.max(-10000, Math.min(10000, raw));
    }
  }
  return Object.keys(result).length > 0 ? result as StatBonus : undefined;
}

function sanitizeItem(
  value: unknown,
  index: number,
  usedUids: Set<string>,
  requiredSlot?: EquipSlot
): ItemInstance | null {
  if (!isRecord(value) || typeof value.defId !== "string") return null;
  const def = ITEMS[value.defId];
  if (!def || (requiredSlot && (def.category !== "equipment" || def.slot !== requiredSlot))) return null;
  const uid =
    typeof value.uid === "string" && value.uid.length > 0 && value.uid.length <= 100 && !usedUids.has(value.uid)
      ? value.uid
      : `repair_${value.defId}_${index}`;
  if (usedUids.has(uid)) return null;
  usedUids.add(uid);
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
  const bonusStats = sanitizeBonusStats(value.bonusStats);
  if (bonusStats) instance.bonusStats = bonusStats;
  return instance;
}

function sanitizeItemList(value: unknown, usedUids: Set<string>): ItemInstance[] {
  if (!Array.isArray(value)) return [];
  const result: ItemInstance[] = [];
  for (const [index, raw] of value.slice(0, MAX_SAVED_ITEMS).entries()) {
    const item = sanitizeItem(raw, index, usedUids);
    if (item) result.push(item);
  }
  return result;
}

function sanitizeQuestState(value: unknown): SaveDataV2["quests"] {
  if (!isRecord(value)) return {};
  const quests: SaveDataV2["quests"] = {};
  for (const [key, raw] of Object.entries(value).slice(0, 256)) {
    if (!isRecord(raw)) continue;
    const questId = typeof raw.questId === "string" ? raw.questId.slice(0, 96) : key.slice(0, 96);
    const state = raw.state;
    if (!questId || !["available", "active", "completable", "completed"].includes(String(state))) continue;
    const counts: Record<string, number> = {};
    if (isRecord(raw.counts)) {
      for (const [objectiveId, count] of Object.entries(raw.counts).slice(0, 64)) {
        counts[objectiveId.slice(0, 96)] = finiteInteger(count, 0, 0, 1_000_000);
      }
    }
    quests[key.slice(0, 96)] = {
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
    result[key.slice(0, 96)] = finiteInteger(count, 0, 0, 1_000_000);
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
          typeof raw.bannerId !== "string" ||
          typeof raw.rarity !== "string" ||
          !VALID_RARITIES.includes(raw.rarity as Rarity)
        ) {
          return [];
        }
        return [{
          itemId: raw.itemId.slice(0, 96),
          bannerId: raw.bannerId.slice(0, 96),
          rarity: raw.rarity as Rarity,
          at: finiteInteger(raw.at, 0, 0, Date.now()),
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

export function sanitizeSaveData(value: unknown): SaveDataV3 | null {
  if (!isRecord(value) || (value.version !== 2 && value.version !== 3)) return null;
  if (typeof value.classId !== "string" || !VALID_CLASSES.has(value.classId as SaveDataV2["classId"])) return null;
  if (!isRecord(value.player)) return null;

  const player = value.player;
  const legacyTown = WAYPOINTS.find((waypoint) => waypoint.id === "wp_town");
  const usedUids = new Set<string>();
  const equipment: Partial<Record<EquipSlot, ItemInstance>> = {};
  if (isRecord(value.equipment)) {
    for (const slot of VALID_SLOTS) {
      const item = sanitizeItem(value.equipment[slot], 1000 + VALID_SLOTS.indexOf(slot), usedUids, slot);
      if (item) equipment[slot] = item;
    }
  }
  const bag = sanitizeItemList(value.bag, usedUids);
  const stash = sanitizeItemList(value.stash, usedUids);
  const rawStats = isRecord(value.stats) ? value.stats : {};
  const autoSellRaw = isRecord(value.autoSell) ? value.autoSell : {};
  const autoSellMode =
    typeof autoSellRaw.maxRarity === "string" && VALID_AUTO_SELL_MODES.includes(autoSellRaw.maxRarity as AutoSellMode)
      ? autoSellRaw.maxRarity as AutoSellMode
      : "off";
  const allocatedRaw = isRecord(player.allocatedStats) ? player.allocatedStats : {};
  const respawn = typeof player.respawnWaypointId === "string" &&
    /^[A-Za-z0-9:_-]{1,96}$/.test(player.respawnWaypointId)
      ? player.respawnWaypointId
      : "wp_town";
  const progressionRaw = isRecord(value.progression) ? value.progression : {};
  const selectedCosmetic = (raw: unknown, fallback: string) =>
    typeof raw === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(raw) ? raw : fallback;
  const savedAt = finiteInteger(value.savedAt, Date.now(), 0, Date.now());
  let mapId: MapId = "town";
  if (value.version !== 2) {
    if (value.mapId === undefined) {
      mapId = getBiomeAtTile(
        Math.floor(finiteNumber(player.x, 0, -100_000, 100_000) / TILE_SIZE),
        Math.floor(finiteNumber(player.y, 0, -100_000, 100_000) / TILE_SIZE)
      );
    } else if (isMapId(value.mapId)) {
      mapId = value.mapId;
    }
  }

  return {
    version: 3,
    savedAt,
    mapId,
    classId: value.classId as SaveDataV2["classId"],
    player: {
      ...(typeof player.name === "string" ? { name: player.name.trim().slice(0, 64) } : {}),
      x:
        value.version === 2 && legacyTown
          ? legacyTown.tx * TILE_SIZE + 8
          : finiteNumber(player.x, 0, -100_000, 100_000),
      y:
        value.version === 2 && legacyTown
          ? legacyTown.ty * TILE_SIZE + 8
          : finiteNumber(player.y, 0, -100_000, 100_000),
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
      respawnWaypointId: value.version === 2 ? "wp_town" : respawn,
    },
    equipment,
    bag,
    bagCapacity: finiteInteger(value.bagCapacity, 40, 40, 80),
    backpackTier: finiteInteger(value.backpackTier, 0, 0, 4),
    stash,
    autoSell: {
      maxRarity: autoSellMode,
      includeOffClass: autoSellRaw.includeOffClass === true,
    },
    unlockedWaypoints: cleanIdList(value.unlockedWaypoints),
    openedChests: cleanIdList(value.openedChests),
    openedChestsByMap: sanitizeMapIdListRecord(value.openedChestsByMap),
    unlockedMapWaypointsByMap: sanitizeMapIdListRecord(value.unlockedMapWaypointsByMap),
    discoveredMapIds: cleanIdList(value.discoveredMapIds).filter(isMapId),
    discoveredLore: cleanIdList(value.discoveredLore),
    unlockedHiddenItems: cleanIdList(value.unlockedHiddenItems),
    unlockedHiddenRecipes: cleanIdList(value.unlockedHiddenRecipes),
    defeatedBossIds: cleanIdList(value.defeatedBossIds),
    seenCutscenes: cleanIdList(value.seenCutscenes),
    tutorialCompleted: value.tutorialCompleted === true,
    gachaState: sanitizeGachaState(value.gachaState),
    progression: {
      completedTrials: cleanIdList(progressionRaw.completedTrials),
      chronicleEntries: cleanIdList(progressionRaw.chronicleEntries),
      selectedTitle: selectedCosmetic(progressionRaw.selectedTitle, "wanderer"),
      selectedAura: selectedCosmetic(progressionRaw.selectedAura, "none"),
    },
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

export function migrateV2toV3(value: unknown): SaveDataV3 | null {
  if (!isRecord(value) || value.version !== 2) return null;
  return sanitizeSaveData(value);
}

export class SaveSystem {
  private accountScope: string | null = null;
  private guestSaveMemory: SaveDataV2 | null = null;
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
  cloudSyncStatus: CloudSaveStatus = "idle";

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

  private getStorage(): Storage | null {
    try {
      return this.accountScope ? localStorage : sessionStorage;
    } catch {
      return null;
    }
  }

  private readScopedValue(base: string): string | null {
    const store = this.getStorage();
    if (!store) return null;
    try {
      const current = store.getItem(this.scopedKey(base));
      if (current || !this.accountScope) return current;
      const legacyKey = `${base}:account:${encodeURIComponent(this.accountScope)}`;
      return store.getItem(legacyKey);
    } catch {
      return null;
    }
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

  load(): SaveDataV2 | null {
    if (this.isGuestMode && this.guestSaveMemory) return this.guestSaveMemory;
    const raw = this.readScopedValue(SAVE_KEY);
    if (!raw) return null;
    try {
      const cleaned = sanitizeSaveData(JSON.parse(raw));
      if (!cleaned) return null;
      if (this.isGuestMode) {
        this.guestSaveMemory = cleaned;
      } else {
        const storage = this.getStorage();
        try {
          storage?.setItem(this.scopedKey(SAVE_KEY), JSON.stringify(cleaned));
        } catch {
          // Keep the valid legacy save readable if migration cannot be written.
        }
      }
      return cleaned;
    } catch {
      return null;
    }
  }

  save(data: SaveDataV2): boolean {
    const cleaned = sanitizeSaveData(data);
    if (!cleaned) return false;
    if (this.isGuestMode) this.guestSaveMemory = cleaned;
    const store = this.getStorage();
    if (!store) {
      if (!this.isGuestMode && this.cloudProvider) this.queueCloudSave(cleaned);
      return this.isGuestMode;
    }
    try {
      store.setItem(this.scopedKey(SAVE_KEY), JSON.stringify(cleaned));
      if (!this.isGuestMode && this.cloudProvider) this.queueCloudSave(cleaned);
      return true;
    } catch {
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
        player: { ...guestSave.player, name: username.trim().slice(0, 16) },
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
      const remote = await this.cloudProvider.importLocalSave(
        local,
        this.cloudVersion,
        this.cloudImportKey || (this.cloudImportKey = this.createIdempotencyKey())
      );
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
      return;
    }
    const storage = this.getStorage();
    if (!storage) throw new Error("Không thể lưu save cloud vào bộ nhớ trình duyệt.");
    storage.setItem(this.scopedKey(SAVE_KEY), JSON.stringify(cleaned));
  }

  clear() {
    if (this.isGuestMode) this.guestSaveMemory = null;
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
