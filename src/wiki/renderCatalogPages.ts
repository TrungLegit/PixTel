/**
 * PIXTEL Wiki — Pure TypeScript HTML & DOM Renderers for all 8 Auto-Generated Catalog Domains
 * plus individual detail views (`item/<id>`, `enemy/<id>`, `map/<id>`).
 *
 * Browser-safe & Node-SSR-safe: zero `node:*` imports, strict XSS HTML escaping,
 * locale-consistent number formatting, and spoiler masking with `[Hiện Spoiler]`.
 */

export type WikiRarity = "common" | "uncommon" | "rare" | "epic" | "cursed" | "legendary";
export type WikiClassId = "prism_knight" | "chroma_mage" | "bit_rogue" | "pixel_tinker" | "chroma_ranger";
export type WikiLootSourceKind = "enemy" | "boss" | "chest" | "mine";

export interface WikiStatBonus {
  atk?: number;
  mag?: number;
  def?: number;
  maxHp?: number;
  spd?: number;
  aspdPct?: number;
  crit?: number;
  critRate?: number;
  critDmgPct?: number;
  moveSpeed?: number;
  moveSpeedPct?: number;
  lifestealPct?: number;
  fireResPct?: number;
  elementBonus?: number;
  maxStamina?: number;
  staminaCostPct?: number;
  poiseBreakPct?: number;
  skillCdPct?: number;
  projDmgPct?: number;
  projSpeedPct?: number;
  rangePct?: number;
  armorPenPct?: number;
}

export interface WikiObtainSource {
  kind: "drop" | "recipe" | "boss_hidden" | "gacha" | "shop" | "quest" | "lore" | "starter" | "event";
  label: string;
  mapId?: string;
  mapName?: string;
  sourceKind?: WikiLootSourceKind;
  enemyId?: string;
  enemyName?: string;
  recipeId?: string;
  questId?: string;
  loreId?: string;
  bannerId?: string;
  chance?: number;
  guaranteed?: boolean;
  minQty?: number;
  maxQty?: number;
  enhanceLevel?: number;
  goldCost?: number;
  firstClearOnly?: boolean;
  requiresRestoredBiome?: boolean;
  minPlayerLevel?: number | null;
  pityPoolId?: string | null;
  note?: string;
}

export interface WikiItemEntry {
  id: string;
  name: string;
  category: "equipment" | "material" | "consumable";
  slot: string | null;
  slotLabel: string | null;
  rarity: WikiRarity;
  rarityLabel: string;
  rarityColor: string;
  tier: number;
  tierBadge: string;
  tierLabel: string;
  tierColor: string;
  requiredClass: string | null;
  compatibleClasses: WikiClassId[];
  biomeTheme: string | null;
  setId: string | null;
  setName: string | null;
  weaponSkillId: string | null;
  weaponSkillSummary: {
    id: string;
    name: string;
    element: string;
    elementName: string;
    cooldown: number;
    shortDesc: string;
  } | null;
  exoticModId: string | null;
  isExotic: boolean;
  dropOnly: boolean;
  isHidden: boolean;
  hiddenSource: string | null;
  sourceBossId: string | null;
  hiddenDropChance: number | null;
  hiddenHint: string | null;
  isSeasonal: boolean;
  seasonalBannerId: string | null;
  gachaKeyBiome: string | null;
  pigmentElement: string | null;
  exclusiveToMaps: string[];
  sellPrice: number;
  buyPrice: number | null;
  dismantleShards: number | null;
  baseStats: WikiStatBonus | null;
  passiveName: string | null;
  passiveDesc: string | null;
  desc: string;
  lore: string | null;
  obtainSources: WikiObtainSource[];
  usedInRecipes: {
    recipeId: string;
    resultDefId: string;
    resultName: string;
    qty: number;
    isHidden: boolean;
  }[];
  spoiler: boolean;
  spoilerReason: string | null;
}

export interface WikiMapDropRow {
  mapId: string;
  mapName: string;
  tierRank: number;
  minLevel: number;
  recommendedLevel: number;
  sourceKind: WikiLootSourceKind;
  sourceId: string;
  sourceName: string;
  itemId: string;
  itemName: string;
  rarity: WikiRarity;
  category: "equipment" | "material" | "consumable";
  guaranteed: boolean;
  chance: number;
  minQty: number;
  maxQty: number;
  enhanceLevel: number;
  exclusiveToMaps: string[];
  pityPoolId: string | null;
  softPityStart: number | null;
  hardPity: number | null;
  minPlayerLevel: number | null;
  firstClearOnly: boolean;
  requiresRestoredBiome: boolean;
}

export interface WikiEnemyMapSpawn {
  mapId: string;
  mapName: string;
  tierRank: number;
  mapBiome: string;
  isExpansion: boolean;
  spawnedInCamps: boolean;
  scaledLevel: number;
  scaledHp: number;
  scaledAtk: number;
  scaledDef: number;
  maxBleachShield: number;
  initialBleachShield: number;
}

export interface WikiEnemyEntry {
  id: string;
  name: string;
  biome: string;
  biomeName: string;
  level: number;
  isBoss: boolean;
  isWorldBoss: boolean;
  role: string;
  ai: string;
  elementAffinity: string | null;
  elementAffinityName: string | null;
  elementWeakness: string | null;
  elementWeaknessName: string | null;
  baseStats: {
    maxHp: number;
    atk: number;
    def: number;
    spd: number;
    radius: number;
    aggroRadius: number;
    leashRadius: number;
    xp: number;
    gold: [number, number];
    bleachShield: number;
    equipDropChance: number;
    minRarity: WikiRarity;
  };
  mapSpawns: WikiEnemyMapSpawn[];
  lootMaterials: { itemId: string; itemName: string; chance: number }[];
  drops: WikiMapDropRow[];
  hiddenBossDrops: {
    itemId: string;
    itemName: string;
    rarity: WikiRarity;
    chance: number;
    firstClearGuaranteed: boolean;
    enhanceLevel: number;
  }[];
  codex: {
    chapter: string;
    title: string;
    biomeLabel: string;
    lore: string;
    weaknessHint: string;
  } | null;
  arena: { cx: number; cy: number; radius: number; label: string } | null;
  spoiler: boolean;
  spoilerReason: string | null;
}

export interface WikiMapEntry {
  id: string;
  name: string;
  subtitle: string;
  biome: string;
  isExpansion: boolean;
  safeZone: boolean;
  minLevel: number;
  recommendedLevel: number;
  difficultyTier: { rank: number; label: string; color: string };
  enemyLevelRange: [number, number] | null;
  size: { columns: number; rows: number; tileSize: number };
  musicId: string;
  spawnDensity: number;
  portals: {
    id: string;
    toMapId: string;
    toMapName: string;
    minLevel: number;
    destinationWaypointId: string | null;
  }[];
  waypoints: { id: string; name: string; tx: number; ty: number }[];
  mines: { id: string; label: string; tx: number; ty: number; primaryItemId: string | null }[];
  chests: { id: string; label: string; tx: number; ty: number }[];
  enemies: { id: string; name: string; level: number; isBoss: boolean; isWorldBoss: boolean; spoiler: boolean }[];
  bosses: { id: string; name: string; level: number; isWorldBoss: boolean; spoiler: boolean }[];
  qualityWeights: Record<string, number | undefined>;
  exclusives: { itemId: string; itemName: string; rarity: WikiRarity }[];
  pityPoolIds: string[];
  drops: Record<WikiLootSourceKind, WikiMapDropRow[]>;
  dropRowCount: number;
  spoiler: boolean;
}

export interface WikiClassEntry {
  id: WikiClassId;
  name: string;
  vnName: string;
  role: string;
  weaponType: string;
  accent: string;
  secondary: string;
  baseStats: {
    hp: number;
    atk: number;
    def: number;
    spd: number;
    crit: number;
    critMult: number;
    atkCooldown: number;
    skillCooldown: number;
    dashCooldown: number;
  };
  statGrowth?: {
    hp: number;
    atk: number;
    def: number;
    crit: number;
  };
  resource?: {
    name: string;
    shortTag: string;
    color: string;
    max: number;
    perLevel?: number;
    regenPerSec: number;
    regenDelay: number;
    costs: {
      dash: number;
      sprintPerSec: number;
      charge: number;
      skillE: number;
      skillE2: number;
    };
    passiveRefundDesc: string;
    overdriveGain: {
      lmb: number;
      skillE: number;
      special: number;
      specialDesc: string;
    };
  };
  uiBars: { hp: number; atk: number; spd: number };
  passive?: { name: string; desc: string };
  skills: {
    lmb: { name: string; desc: string };
    charge: { name: string; desc: string };
    skill: { name: string; desc: string };
    ult: { name: string; desc: string };
  };
  previewFx: string;
  starterWeaponId: string;
  starterWeaponName: string;
  progressionWeapons: Record<string, { itemId: string; itemName: string; rarity: WikiRarity }>;
  compatibleWeapons: {
    weaponId: string;
    weaponName: string;
    rarity: WikiRarity;
    tier: number;
    isExotic: boolean;
    isHidden: boolean;
    isSeasonal: boolean;
    skillId: string | null;
    skillName: string | null;
    element: string | null;
    elementName: string | null;
    cooldown: number | null;
    shortDesc: string | null;
    detailDesc: string | null;
    spoiler: boolean;
  }[];
}

export interface WikiWeaponSkillEntry {
  id: string;
  name: string;
  shortDesc: string;
  detailDesc: string;
  iconKey: string;
  cooldown: number;
  element: string;
  elementName: string;
  accent: string;
  weapons: { itemId: string; itemName: string; requiredClass: string | null; spoiler: boolean }[];
}

export interface WikiElementEntry {
  id: string;
  name: string;
  shortLabel: string;
  color: string;
  accent: string;
  role: string;
  mechanic: string;
  isInfusable: boolean;
  isPrism: boolean;
  pigmentId: string | null;
  pigmentName: string | null;
  infuseBonusDesc: string | null;
}

export interface WikiReactionEntry {
  key: string;
  elements: [string, string];
  elementNames: [string, string];
  group: "original" | "expanded" | "prism";
  vnName: string;
  enName: string;
  shortTag: string;
  color: string;
  atkMult: number;
  radiusPx: number;
  summary: string;
}

export interface WikiRecipeEntry {
  id: string;
  resultDefId: string;
  resultName: string;
  resultRarity: WikiRarity;
  resultTier: number;
  resultCategory: string;
  goldCost: number;
  requiredLevel: number | null;
  materials: { defId: string; itemName: string; rarity: WikiRarity; qty: number }[];
  desc: string;
  isHidden: boolean;
  hiddenUnlockRule: string | null;
  revealMaterialId: string | null;
  revealMaterialName: string | null;
  unlockHint: string | null;
  spoiler: boolean;
  spoilerReason: string | null;
}

export interface WikiQuestEntry {
  id: string;
  title: string;
  chapter: string | null;
  act: number | null;
  category: "main" | "side" | "bounty";
  isMain: boolean;
  repeatable: boolean;
  chainName: string | null;
  recommendedLevel: number | null;
  giverNpcId: string;
  giverNpcName: string;
  prereqQuestId: string | null;
  prereqQuestTitle: string | null;
  summary: string;
  loreNote: string | null;
  objectives: {
    id: string;
    kind: string;
    targetId: string | null;
    targetName: string | null;
    required: number;
    label: string;
  }[];
  rewards: {
    gold: number;
    xp: number;
    items: { defId: string; itemName: string; rarity: WikiRarity; qty: number }[];
    classRewards: {
      key: string;
      byClass: Record<WikiClassId, { itemId: string; itemName: string; rarity: WikiRarity }>;
    }[];
  };
  spoiler: boolean;
  spoilerReason: string | null;
}

export interface WikiLoreTabletEntry {
  id: string;
  chapter: string;
  act: number | null;
  title: string;
  biome: string;
  biomeName: string;
  tx: number;
  ty: number;
  author: string;
  accent: string;
  excerpt: string;
  body: string[];
  rewardXp: number;
  rewardGold: number;
  rewardItem: { defId: string; itemName: string; rarity: WikiRarity; qty: number } | null;
  spoiler: boolean;
  spoilerReason: string | null;
}

export interface WikiTrialShrineEntry {
  id: string;
  title: string;
  biome: string;
  biomeName: string;
  tx: number;
  ty: number;
  mode: string;
  durationSec: number;
  target: number;
  description: string;
  rewardGold: number;
  rewardXp: number;
  spoiler: boolean;
  spoilerReason: string | null;
}

export interface WikiCatalogData {
  version: number;
  schemaVersion: number;
  generatedFrom: {
    mapDropsVersion: number;
    mapDropsSchemaVersion: number;
    mapDropsRowCount: number;
    mapDropsTableCount: number;
  };
  stats: {
    itemCount: number;
    enemyCount: number;
    bossCount: number;
    mapCount: number;
    classCount: number;
    weaponSkillCount: number;
    elementCount: number;
    reactionCount: number;
    recipeCount: number;
    questCount: number;
    loreTabletCount: number;
    trialShrineCount: number;
    spoilerCount: number;
  };
  rarities: Record<string, { label: string; color: string; statMult: number; enhanceMult: number; tier: number }>;
  tiers: Record<string, { tier: number; roman: string; badge: string; label: string; color: string; bg: string }>;
  sets: {
    id: string;
    name: string;
    color: string;
    maxPieces: number;
    pieceIds: string[];
    twoPieceLabel: string;
    threePieceLabel: string | null;
    fourPieceLabel: string | null;
    threePieceAuraLabel: string | null;
  }[];
  items: WikiItemEntry[];
  enemies: WikiEnemyEntry[];
  maps: WikiMapEntry[];
  lootSystem: {
    luckConfig: {
      chanceBoostFactor: number;
      goldBonusFactor: number;
      maxNonGuaranteedChance: number;
    };
    pityRules: Record<
      string,
      {
        poolId: string;
        softPityStart: number;
        softPityStep: number;
        hardPity: number;
        targetRarityOrItemIds: string[];
        mapId: string;
        sourceKind: WikiLootSourceKind;
      }
    >;
    exclusives: {
      byMap: Record<string, string[]>;
      items: { itemId: string; name: string; rarity: WikiRarity; category: string; maps: string[] }[];
    };
  };
  classes: WikiClassEntry[];
  weaponSkills: WikiWeaponSkillEntry[];
  elements: WikiElementEntry[];
  reactions: WikiReactionEntry[];
  prismRefraction: {
    rule: WikiReactionEntry;
    boltCount: number;
    preservesPrimer: boolean;
    peakPartners: {
      elementId: string;
      elementName: string;
      partnerId: string;
      partnerName: string;
      reactionKey: string;
      reactionName: string;
    }[];
  };
  forge: {
    recipes: WikiRecipeEntry[];
    enhancement: {
      maxLevel: number;
      catalystShardId: string;
      catalystShardName: string;
      catalystShardCost: number;
      catalystBonusPct: number;
      milestones: { level: number; title: string; summary: string }[];
      levels: {
        level: number;
        goldCost: number;
        materials: { defId: string; itemName: string; qty: number }[];
        baseRate: number;
        catalystEligible: boolean;
        catalystBonusPct: number;
        failPityGain: number;
        milestoneSummary: string | null;
      }[];
      rarityMultipliers: Record<string, number>;
    };
    infusion: {
      requiredEnhanceLevel: number;
      goldCost: number;
      elements: {
        element: string;
        label: string;
        elementName: string;
        color: string;
        pigmentId: string;
        pigmentName: string;
        bonusHint: string;
      }[];
    };
    fateForge: {
      goldCost: number;
      sacrificeCount: number;
      excludedFlags: string[];
      tiers: {
        sacrificeRarity: WikiRarity;
        sacrificeRarityLabel: string;
        goldCost: number;
        odds: { rarity: WikiRarity; label: string; chance: number }[];
      }[];
      fateDieItemId: string;
      fateDieItemName: string;
      fateDieDesc: string;
    };
  };
  quests: WikiQuestEntry[];
  lore: {
    prologue: { worldName: string; headline: string; paragraphs: string[] };
    tablets: WikiLoreTabletEntry[];
    trialShrines: WikiTrialShrineEntry[];
    bossCodex: {
      enemyId: string;
      chapter: string;
      name: string;
      title: string;
      biomeLabel: string;
      lore: string;
      weaknessHint: string;
      spoiler: boolean;
    }[];
    npcs: { id: string; name: string; role: string; kind: string; tx: number; ty: number; greeting: string }[];
  };
}

export interface CatalogRenderOptions {
  showSpoilers?: boolean;
  revealedSpoilers?: ReadonlySet<string>;
  activeFilter?: string;
  searchQuery?: string;
  onNavigate?: (route: string) => void;
  onRevealSpoiler?: (spoilerKey: string) => void;
}

// =========================================================================
// SAFE HTML ESCAPING & FORMATTING HELPERS
// =========================================================================

export function escapeHtml(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHexColor(color: string | null | undefined, fallback = "#8fa2d6"): string {
  if (typeof color === "string" && /^#[0-9a-fA-F]{3,8}$/.test(color.trim())) {
    return color.trim();
  }
  return fallback;
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 100) / 100;
  const parts = String(rounded).split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return parts.length > 1 ? `${parts[0]},${parts[1]}` : parts[0];
}

export function formatPercent(chance: number): string {
  if (!Number.isFinite(chance)) return "0%";
  const pct = Math.round(chance * 10000) / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct}%`;
}

export function formatQtyRange(minQty: number, maxQty: number): string {
  return minQty === maxQty ? `×${formatNumber(minQty)}` : `×${formatNumber(minQty)}–${formatNumber(maxQty)}`;
}

export function formatStatBonusList(stats: WikiStatBonus | null | undefined): string[] {
  if (!stats) return [];
  const bits: string[] = [];
  const add = (val: number | undefined, suffix: string) => {
    if (typeof val === "number" && val !== 0) {
      bits.push(`${val > 0 ? "+" : ""}${formatNumber(val)} ${suffix}`);
    }
  };
  add(stats.atk, "ATK");
  add(stats.mag, "MAG");
  add(stats.def, "DEF");
  add(stats.maxHp, "HP");
  add(stats.spd ?? stats.moveSpeed, "SPD");
  add(stats.aspdPct, "% Tốc Đánh");
  add(stats.moveSpeedPct, "% Tốc Chạy");
  add(stats.critRate ?? stats.crit, "% CRIT");
  add(stats.critDmgPct, "% Crit DMG");
  add(stats.elementBonus, "% ELEM");
  add(stats.lifestealPct, "% Hút Máu");
  add(stats.fireResPct, "% Kháng Lửa");
  add(stats.maxStamina, "Thể Lực");
  add(stats.staminaCostPct, "% Tiêu Hao Lực");
  add(stats.poiseBreakPct, "% Phá Giáp Trắng");
  add(stats.armorPenPct, "% Xuyên Giáp");
  add(stats.projDmgPct, "% ST Đạn");
  add(stats.projSpeedPct, "% Tốc Đạn");
  add(stats.rangePct, "% Tầm Bắn");
  add(stats.skillCdPct, "% Hồi Chiêu [E]");
  return bits;
}

function isSpoilerVisible(spoiler: boolean, spoilerKey: string, opts?: CatalogRenderOptions): boolean {
  if (!spoiler) return true;
  if (opts?.showSpoilers) return true;
  if (opts?.revealedSpoilers?.has(spoilerKey)) return true;
  return false;
}

function renderRouteLink(route: string, labelHtml: string, className = "wiki-link"): string {
  const safeRoute = escapeHtml(route);
  return `<a href="#${safeRoute}" class="${escapeHtml(className)}" data-wiki-route="${safeRoute}">${labelHtml}</a>`;
}

function renderRevealButton(spoilerKey: string, label = "[Hiện Spoiler]"): string {
  const escapedKey = escapeHtml(spoilerKey);
  return `<button type="button" class="wiki-spoiler-reveal-btn px-btn sm" data-wiki-reveal="${escapedKey}" data-reveal-spoiler="${escapedKey}">${escapeHtml(
    label
  )}</button>`;
}

function renderMaskedCard(
  spoilerKey: string,
  badge: string,
  reason: string | null,
  extraClasses = ""
): string {
  return `<article class="wiki-card wiki-spoiler-card wiki-spoiler-masked ${escapeHtml(
    extraClasses
  )}" data-spoiler-key="${escapeHtml(spoilerKey)}">
    <div class="wiki-spoiler-head">
      <span class="wiki-badge wiki-badge-spoiler">SPOILER · ${escapeHtml(badge)}</span>
      ${renderRevealButton(spoilerKey)}
    </div>
    <p class="wiki-spoiler-mask-text">Nội dung ẩn để tránh tiết lộ cốt truyện (${escapeHtml(
      reason ?? "Hậu kỳ / Bí mật"
    )}).</p>
  </article>`;
}

const CLASS_LABEL_VI: Record<WikiClassId, string> = {
  prism_knight: "Vệ Binh Lăng Kính",
  chroma_mage: "Pháp Sư Sắc Độ",
  bit_rogue: "Sát Thủ Điểm Ảnh",
  pixel_tinker: "Kỹ Sư Mạch Sáng",
  chroma_ranger: "Xạ Thủ Tinh Linh",
};

const SOURCE_KIND_LABEL_VI: Record<WikiLootSourceKind, string> = {
  enemy: "Quái Thường / Tinh Anh",
  boss: "Boss Đấu Trường",
  chest: "Rương Kho Báu",
  mine: "Mỏ Khoáng Sản",
};

// =========================================================================
// 1. ITEMS LIST & ITEM DETAIL
// =========================================================================

export function renderItemsPageHtml(catalog: WikiCatalogData, opts: CatalogRenderOptions = {}): string {
  const filter = opts.activeFilter ?? "all";
  const query = (opts.searchQuery ?? "").trim().toLowerCase();

  const filtered = catalog.items.filter((item) => {
    if (filter === "equipment" && item.category !== "equipment") return false;
    if (filter === "consumable" && item.category !== "consumable") return false;
    if (filter === "material" && item.category !== "material") return false;
    if (filter === "exotic" && !item.isExotic) return false;
    if (filter === "seasonal" && !item.isSeasonal) return false;
    if (filter === "hidden" && !item.isHidden) return false;
    if (query) {
      const visible = isSpoilerVisible(item.spoiler, `item:${item.id}`, opts);
      if (!visible) return false;
      const haystack = `${item.id} ${item.name} ${item.desc} ${item.rarityLabel}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  const filters: { id: string; label: string }[] = [
    { id: "all", label: `Tất Cả (${formatNumber(catalog.items.length)})` },
    { id: "equipment", label: "Trang Bị" },
    { id: "consumable", label: "Tiêu Thụ" },
    { id: "material", label: "Nguyên Liệu" },
    { id: "exotic", label: "Độc Lạ" },
    { id: "seasonal", label: "Theo Mùa" },
    { id: "hidden", label: "Bí Ẩn" },
  ];

  const cards = filtered
    .map((item) => {
      const spoilerKey = `item:${item.id}`;
      if (!isSpoilerVisible(item.spoiler, spoilerKey, opts)) {
        return renderMaskedCard(spoilerKey, item.tierBadge, item.spoilerReason, "wiki-item-card");
      }

      const flags: string[] = [];
      if (item.isExotic) flags.push(`<span class="wiki-badge wiki-badge-exotic">Độc Lạ</span>`);
      if (item.isHidden) flags.push(`<span class="wiki-badge wiki-badge-hidden">Bí Ẩn</span>`);
      if (item.isSeasonal) flags.push(`<span class="wiki-badge wiki-badge-seasonal">Theo Mùa</span>`);

      const stats = formatStatBonusList(item.baseStats).slice(0, 4);
      const classText =
        item.category === "equipment"
          ? item.requiredClass && item.requiredClass !== "all"
            ? CLASS_LABEL_VI[item.requiredClass as WikiClassId] ?? item.requiredClass
            : "Mọi Class"
          : item.category === "consumable"
            ? "Tiêu Thụ"
            : "Nguyên Liệu";

      const obtainText =
        item.obtainSources.length > 0
          ? item.obtainSources
              .slice(0, 2)
              .map((s) => escapeHtml(s.label))
              .join(" · ")
          : "Chưa ghi nhận nguồn rơi";

      return `<article class="wiki-card wiki-item-card" data-item-id="${escapeHtml(
        item.id
      )}" style="border-color:${safeHexColor(item.rarityColor)}">
        <div class="wiki-card-top">
          <span class="wiki-badge" style="color:${safeHexColor(item.tierColor)}">${escapeHtml(
            item.tierBadge
          )}</span>
          <span class="wiki-badge" style="color:${safeHexColor(item.rarityColor)}">${escapeHtml(
            item.rarityLabel
          )}</span>
          ${item.slotLabel ? `<span class="wiki-badge">${escapeHtml(item.slotLabel)}</span>` : ""}
          ${flags.join("")}
        </div>
        <h3 class="wiki-card-title">${renderRouteLink(`item/${item.id}`, escapeHtml(item.name))}</h3>
        <div class="wiki-card-meta">${escapeHtml(classText)} · Bán ${formatNumber(item.sellPrice)}G${
          item.weaponSkillSummary
            ? ` · [E] ${escapeHtml(item.weaponSkillSummary.name)} (${escapeHtml(
                item.weaponSkillSummary.elementName
              )})`
            : ""
        }</div>
        ${stats.length ? `<div class="wiki-stat-chips">${stats.map((s) => `<span>${escapeHtml(s)}</span>`).join("")}</div>` : ""}
        <p class="wiki-card-desc">${escapeHtml(item.desc)}</p>
        <div class="wiki-card-footer">
          <span class="wiki-obtain-preview">Nguồn: ${obtainText}</span>
          ${renderRouteLink(`item/${item.id}`, "Chi tiết →", "px-btn sm")}
        </div>
      </article>`;
    })
    .join("\n");

  return `<section class="wiki-section" data-wiki-section="items">
    <header class="wiki-section-header">
      <div>
        <h2>Kho Vật Phẩm &amp; Trang Bị</h2>
        <p class="wiki-section-sub">Tổng hợp ${formatNumber(
          catalog.stats.itemCount
        )} vật phẩm trích xuất trực tiếp từ dữ liệu nguồn (chỉ số gốc, kỹ năng [E], nguồn rơi &amp; công thức rèn).</p>
      </div>
    </header>
    <div class="wiki-filter-bar" role="tablist">
      ${filters
        .map(
          (f) =>
            `<button type="button" class="px-btn sm ${
              filter === f.id ? "active" : ""
            }" data-wiki-filter="${escapeHtml(f.id)}" data-wiki-route="${escapeHtml(
              `#items?filter=${f.id}`
            )}">${escapeHtml(f.label)}</button>`
        )
        .join("")}
    </div>
    <div class="wiki-grid">
      ${cards || `<p class="wiki-empty">Không tìm thấy vật phẩm phù hợp bộ lọc hiện tại.</p>`}
    </div>
  </section>`;
}

export function renderItemDetailHtml(
  catalog: WikiCatalogData,
  itemId: string,
  opts: CatalogRenderOptions = {}
): string {
  const item = catalog.items.find((it) => it.id === itemId);
  if (!item) {
    return `<section class="wiki-section" data-wiki-section="item-detail">
      <h2>Không tìm thấy vật phẩm</h2>
      <p>Mã vật phẩm <code>${escapeHtml(itemId)}</code> không tồn tại trong danh mục.</p>
      ${renderRouteLink("items", "← Quay lại Kho Vật Phẩm", "px-btn sm")}
    </section>`;
  }

  const spoilerKey = `item:${item.id}`;
  if (!isSpoilerVisible(item.spoiler, spoilerKey, opts)) {
    return `<section class="wiki-section" data-wiki-section="item-detail">
      <div class="wiki-breadcrumb">${renderRouteLink("items", "← Kho Vật Phẩm")}</div>
      ${renderMaskedCard(spoilerKey, item.tierBadge, item.spoilerReason)}
    </section>`;
  }

  const stats = formatStatBonusList(item.baseStats);
  const setDef = item.setId ? catalog.sets.find((s) => s.id === item.setId) : null;
  const enemyMap = new Map(catalog.enemies.map((e) => [e.id, e]));
  const questMap = new Map(catalog.quests.map((q) => [q.id, q]));
  const loreMap = new Map(catalog.lore.tablets.map((t) => [t.id, t]));

  const obtainRows = item.obtainSources
    .map((src) => {
      const enemyDef = src.enemyId ? enemyMap.get(src.enemyId) : undefined;
      const questDef = src.questId ? questMap.get(src.questId) : undefined;
      const loreDef = src.loreId ? loreMap.get(src.loreId) : undefined;

      const enemyHidden = Boolean(
        src.enemyId && enemyDef?.spoiler && !isSpoilerVisible(true, `enemy:${src.enemyId}`, opts)
      );
      const questHidden = Boolean(
        src.questId && questDef?.spoiler && !isSpoilerVisible(true, `quest:${src.questId}`, opts)
      );
      const loreHidden = Boolean(
        src.loreId && loreDef?.spoiler && !isSpoilerVisible(true, `lore:${src.loreId}`, opts)
      );

      let targetCell = escapeHtml(src.label);
      if (enemyHidden && src.enemyId) {
        const mapPart = src.mapId ? `${renderRouteLink(`map/${src.mapId}`, escapeHtml(src.mapName ?? src.mapId))} · ` : "";
        targetCell = `${mapPart}${renderRevealButton(`enemy:${src.enemyId}`, "[Hiện Boss/Quái Hồi V]")}`;
      } else if (questHidden && src.questId) {
        targetCell = renderRevealButton(`quest:${src.questId}`, "[Hiện Nhiệm Vụ Hồi V]");
      } else if (loreHidden && src.loreId) {
        targetCell = renderRevealButton(`lore:${src.loreId}`, "[Hiện Bia Ký Hồi V]");
      } else if (src.mapId && src.enemyId) {
        targetCell = `${renderRouteLink(`map/${src.mapId}`, escapeHtml(src.mapName ?? src.mapId))} · ${renderRouteLink(
          `enemy/${src.enemyId}`,
          escapeHtml(src.enemyName ?? src.enemyId)
        )}`;
      } else if (src.mapId) {
        targetCell = `${renderRouteLink(`map/${src.mapId}`, escapeHtml(src.mapName ?? src.mapId))} · ${escapeHtml(
          src.label
        )}`;
      } else if (src.enemyId) {
        targetCell = renderRouteLink(`enemy/${src.enemyId}`, escapeHtml(src.label));
      } else if (src.recipeId) {
        targetCell = renderRouteLink("forge", escapeHtml(src.label));
      } else if (src.questId) {
        targetCell = renderRouteLink("quests", escapeHtml(src.label));
      } else if (src.loreId) {
        targetCell = renderRouteLink("lore", escapeHtml(src.label));
      } else if (src.kind === "event") {
        targetCell = renderRouteLink("events", escapeHtml(src.label));
      }

      const rateText = src.guaranteed
        ? "100% (Chắc chắn)"
        : typeof src.chance === "number"
          ? formatPercent(src.chance)
          : typeof src.goldCost === "number"
            ? `${formatNumber(src.goldCost)} G`
            : "—";
      const qtyText =
        typeof src.minQty === "number" && typeof src.maxQty === "number"
          ? formatQtyRange(src.minQty, src.maxQty)
          : "×1";
      const condBits: string[] = [];
      if (src.enhanceLevel) condBits.push(`+${src.enhanceLevel}`);
      if (src.firstClearOnly) condBits.push("Lần đầu");
      if (src.requiresRestoredBiome) condBits.push("Cần khôi phục vùng");
      if (src.minPlayerLevel) condBits.push(`Lv.${src.minPlayerLevel}+`);
      if (src.pityPoolId) condBits.push(`Pity: ${src.pityPoolId}`);
      if (src.note) condBits.push(src.note);

      return `<tr>
        <td>${escapeHtml(src.kind.toUpperCase())}</td>
        <td>${targetCell}</td>
        <td>${escapeHtml(rateText)}</td>
        <td>${escapeHtml(qtyText)}</td>
        <td>${escapeHtml(condBits.join(" · ") || "—")}</td>
      </tr>`;
    })
    .join("");

  return `<section class="wiki-section wiki-detail" data-wiki-section="item-detail" data-item-id="${escapeHtml(
    item.id
  )}">
    <div class="wiki-breadcrumb">${renderRouteLink("items", "← Kho Vật Phẩm")}</div>
    <header class="wiki-detail-header" style="border-color:${safeHexColor(item.rarityColor)}">
      <div class="wiki-card-top">
        <span class="wiki-badge" style="color:${safeHexColor(item.tierColor)}">${escapeHtml(item.tierLabel)}</span>
        <span class="wiki-badge" style="color:${safeHexColor(item.rarityColor)}">${escapeHtml(item.rarityLabel)}</span>
        ${item.slotLabel ? `<span class="wiki-badge">${escapeHtml(item.slotLabel)}</span>` : ""}
        ${item.isExotic ? `<span class="wiki-badge wiki-badge-exotic">Độc Lạ (Drop-Only)</span>` : ""}
        ${item.isHidden ? `<span class="wiki-badge wiki-badge-hidden">Cổ Vật Ẩn</span>` : ""}
        ${item.isSeasonal ? `<span class="wiki-badge wiki-badge-seasonal">Độc Quyền Mùa</span>` : ""}
      </div>
      <h2>${escapeHtml(item.name)}</h2>
      <p class="wiki-detail-id">ID: <code>${escapeHtml(item.id)}</code> · Giá bán: ${formatNumber(
        item.sellPrice
      )}G${item.buyPrice ? ` · Giá mua: ${formatNumber(item.buyPrice)}G` : ""}${
        item.dismantleShards ? ` · Phân rã: +${formatNumber(item.dismantleShards)} Mảnh Lăng Kính` : ""
      }</p>
      <p>${escapeHtml(item.desc)}</p>
      ${item.lore ? `<blockquote class="wiki-quote">${escapeHtml(item.lore)}</blockquote>` : ""}
      ${item.hiddenHint ? `<p class="wiki-hint">Gợi ý mở khóa: ${escapeHtml(item.hiddenHint)}</p>` : ""}
    </header>

    <div class="wiki-detail-grid">
      <div class="wiki-panel">
        <h3>Chỉ Số &amp; Khả Năng Trang Bị</h3>
        ${
          stats.length
            ? `<div class="wiki-stat-chips">${stats.map((s) => `<span>${escapeHtml(s)}</span>`).join("")}</div>`
            : `<p class="wiki-muted">Không cộng chỉ số trang bị trực tiếp.</p>`
        }
        ${
          item.compatibleClasses.length
            ? `<p>Class sử dụng: ${item.compatibleClasses
                .map((c) => escapeHtml(CLASS_LABEL_VI[c] ?? c))
                .join(", ")}</p>`
            : ""
        }
        ${
          item.passiveDesc
            ? `<p class="wiki-passive"><strong>Nội tại${
                item.passiveName ? ` (${escapeHtml(item.passiveName)})` : ""
              }:</strong> ${escapeHtml(item.passiveDesc)}</p>`
            : ""
        }
        ${
          item.weaponSkillSummary
            ? `<div class="wiki-skill-box">
                <strong>Kỹ Năng Vũ Khí [E]: ${escapeHtml(item.weaponSkillSummary.name)}</strong>
                <span class="wiki-badge">${escapeHtml(item.weaponSkillSummary.elementName)} · CD ${formatNumber(
                  item.weaponSkillSummary.cooldown
                )}s</span>
                <p>${escapeHtml(item.weaponSkillSummary.shortDesc)}</p>
              </div>`
            : ""
        }
        ${
          setDef
            ? `<div class="wiki-set-box" style="border-color:${safeHexColor(setDef.color)}">
                <strong>Bộ Trang Bị: ${escapeHtml(setDef.name)}</strong>
                <div>${escapeHtml(setDef.twoPieceLabel)}</div>
                ${setDef.threePieceLabel ? `<div>${escapeHtml(setDef.threePieceLabel)}</div>` : ""}
                ${setDef.fourPieceLabel ? `<div>${escapeHtml(setDef.fourPieceLabel)}</div>` : ""}
              </div>`
            : ""
        }
      </div>

      <div class="wiki-panel">
        <h3>Nguồn Thu Thập (${formatNumber(item.obtainSources.length)})</h3>
        ${
          item.obtainSources.length
            ? `<div class="wiki-table-wrap"><table class="wiki-table">
                <thead><tr><th>Loại</th><th>Nguồn / Bản đồ</th><th>Tỉ lệ / Giá</th><th>SL</th><th>Điều kiện</th></tr></thead>
                <tbody>${obtainRows}</tbody>
              </table></div>`
            : `<p class="wiki-muted">Chưa có nguồn thu thập trực tiếp.</p>`
        }
      </div>
    </div>

    ${
      item.usedInRecipes.length
        ? `<div class="wiki-panel">
            <h3>Dùng Để Chế Tạo</h3>
            <ul class="wiki-list">
              ${item.usedInRecipes
                .map((u) => {
                  const targetItem = catalog.items.find((i) => i.id === u.resultDefId);
                  const hidden = (u.isHidden || targetItem?.spoiler) && !opts.showSpoilers && !opts.revealedSpoilers?.has(`item:${u.resultDefId}`);
                  if (hidden) {
                    return `<li>×${formatNumber(u.qty)} → ${renderRevealButton(`item:${u.resultDefId}`, "[Hiện công thức ẩn]")}</li>`;
                  }
                  return `<li>×${formatNumber(u.qty)} → ${renderRouteLink(
                    `item/${u.resultDefId}`,
                    escapeHtml(u.resultName)
                  )} (${renderRouteLink("forge", "Lò Rèn")})</li>`;
                })
                .join("")}
            </ul>
          </div>`
        : ""
    }
  </section>`;
}

// =========================================================================
// 2. ENEMIES & BOSSES LIST & DETAIL
// =========================================================================

export function renderEnemiesPageHtml(catalog: WikiCatalogData, opts: CatalogRenderOptions = {}): string {
  const filter = opts.activeFilter ?? "all";
  const filtered = catalog.enemies.filter((enemy) => {
    if (filter === "boss" && !enemy.isBoss) return false;
    if (filter === "mini" && enemy.role !== "Boss Phụ") return false;
    if (filter === "mob" && (enemy.isBoss || enemy.role === "Boss Phụ")) return false;
    return true;
  });

  const filters = [
    { id: "all", label: `Tất Cả (${formatNumber(catalog.enemies.length)})` },
    { id: "boss", label: `Boss Vùng & World Boss (${formatNumber(catalog.stats.bossCount)})` },
    { id: "mini", label: "Boss Phụ" },
    { id: "mob", label: "Quái Thường" },
  ];

  const cards = filtered
    .map((enemy) => {
      const spoilerKey = `enemy:${enemy.id}`;
      if (!isSpoilerVisible(enemy.spoiler, spoilerKey, opts)) {
        return renderMaskedCard(spoilerKey, `LV.${enemy.level} · ${enemy.role}`, enemy.spoilerReason);
      }

      const primarySpawn = enemy.mapSpawns[0];
      return `<article class="wiki-card wiki-enemy-card" data-enemy-id="${escapeHtml(enemy.id)}">
        <div class="wiki-card-top">
          <span class="wiki-badge">LV.${formatNumber(enemy.level)}</span>
          <span class="wiki-badge">${escapeHtml(enemy.role)}</span>
          <span class="wiki-badge">${escapeHtml(enemy.biomeName)}</span>
        </div>
        <h3 class="wiki-card-title">${renderRouteLink(`enemy/${enemy.id}`, escapeHtml(enemy.name))}</h3>
        <div class="wiki-stat-chips">
          <span>HP ${formatNumber(enemy.baseStats.maxHp)}${
            primarySpawn && primarySpawn.scaledHp !== enemy.baseStats.maxHp
              ? ` (Scale ${formatNumber(primarySpawn.scaledHp)})`
              : ""
          }</span>
          <span>ATK ${formatNumber(enemy.baseStats.atk)}</span>
          <span>DEF ${formatNumber(enemy.baseStats.def)}</span>
          ${
            enemy.baseStats.bleachShield > 0
              ? `<span>Giáp Trắng ${formatNumber(enemy.baseStats.bleachShield)}</span>`
              : ""
          }
          <span>${formatNumber(enemy.baseStats.xp)} XP</span>
        </div>
        <div class="wiki-card-meta">
          AI: <code>${escapeHtml(enemy.ai)}</code>${
            enemy.elementAffinityName ? ` · Hệ: ${escapeHtml(enemy.elementAffinityName)}` : ""
          }${enemy.elementWeaknessName ? ` · Khắc: ${escapeHtml(enemy.elementWeaknessName)}` : ""}
        </div>
        <div class="wiki-card-footer">
          <span>${formatNumber(enemy.drops.length)} dòng drop</span>
          ${renderRouteLink(`enemy/${enemy.id}`, "Chi tiết →", "px-btn sm")}
        </div>
      </article>`;
    })
    .join("\n");

  return `<section class="wiki-section" data-wiki-section="enemies">
    <header class="wiki-section-header">
      <div>
        <h2>Quái Vật &amp; Thủ Lĩnh (${formatNumber(catalog.stats.enemyCount)})</h2>
        <p class="wiki-section-sub">Bao gồm chỉ số gốc, chỉ số scale thực tế theo từng bản đồ, Thanh Giáp Trắng, điểm yếu nguyên tố và bảng rơi đồ.</p>
      </div>
    </header>
    <div class="wiki-filter-bar">
      ${filters
        .map(
          (f) =>
            `<button type="button" class="px-btn sm ${filter === f.id ? "active" : ""}" data-wiki-filter="${escapeHtml(
              f.id
            )}" data-wiki-route="${escapeHtml(`#enemies?filter=${f.id}`)}">${escapeHtml(f.label)}</button>`
        )
        .join("")}
    </div>
    <div class="wiki-grid">${cards}</div>
  </section>`;
}

export function renderEnemyDetailHtml(
  catalog: WikiCatalogData,
  enemyId: string,
  opts: CatalogRenderOptions = {}
): string {
  const enemy = catalog.enemies.find((e) => e.id === enemyId);
  if (!enemy) {
    return `<section class="wiki-section" data-wiki-section="enemy-detail">
      <h2>Không tìm thấy Quái / Boss</h2>
      <p>Mã <code>${escapeHtml(enemyId)}</code> không tồn tại.</p>
      ${renderRouteLink("enemies", "← Quay lại Quái & Boss", "px-btn sm")}
    </section>`;
  }

  const spoilerKey = `enemy:${enemy.id}`;
  if (!isSpoilerVisible(enemy.spoiler, spoilerKey, opts)) {
    return `<section class="wiki-section" data-wiki-section="enemy-detail">
      <div class="wiki-breadcrumb">${renderRouteLink("enemies", "← Quái & Boss")}</div>
      ${renderMaskedCard(spoilerKey, `LV.${enemy.level} · ${enemy.role}`, enemy.spoilerReason)}
    </section>`;
  }

  const spawnRows = enemy.mapSpawns
    .map(
      (sp) => `<tr>
        <td>${renderRouteLink(`map/${sp.mapId}`, escapeHtml(sp.mapName))} (Tier ${formatNumber(sp.tierRank)})</td>
        <td>LV.${formatNumber(sp.scaledLevel)}</td>
        <td>${formatNumber(sp.scaledHp)}</td>
        <td>${formatNumber(sp.scaledAtk)}</td>
        <td>${formatNumber(sp.scaledDef)}</td>
        <td>${
          sp.maxBleachShield > 0
            ? `${formatNumber(sp.maxBleachShield)}${
                enemy.isBoss ? ` (Mở màn ${formatNumber(sp.initialBleachShield)})` : ""
              }`
            : "0"
        }</td>
      </tr>`
    )
    .join("");

  const itemSpoilerMap = new Map(catalog.items.map((i) => [i.id, i]));
  const dropRows = enemy.drops
    .map((d) => {
      const targetItem = itemSpoilerMap.get(d.itemId);
      const itemKey = `item:${d.itemId}`;
      const itemVisible = isSpoilerVisible(Boolean(targetItem?.spoiler), itemKey, opts);
      return `<tr>
        <td>${renderRouteLink(`map/${d.mapId}`, escapeHtml(d.mapName))}</td>
        <td>${
          itemVisible
            ? renderRouteLink(`item/${d.itemId}`, escapeHtml(d.itemName))
            : `${renderRevealButton(itemKey, "[Hiện Spoiler vật phẩm]")}`
        }</td>
        <td>${escapeHtml(d.guaranteed ? "100%" : formatPercent(d.chance))}</td>
        <td>${escapeHtml(formatQtyRange(d.minQty, d.maxQty))}</td>
        <td>${d.enhanceLevel ? `+${formatNumber(d.enhanceLevel)}` : "—"}</td>
        <td>${escapeHtml(d.pityPoolId ?? "—")}</td>
      </tr>`;
    })
    .join("");

  return `<section class="wiki-section wiki-detail" data-wiki-section="enemy-detail" data-enemy-id="${escapeHtml(
    enemy.id
  )}">
    <div class="wiki-breadcrumb">${renderRouteLink("enemies", "← Quái & Boss")}</div>
    <header class="wiki-detail-header">
      <div class="wiki-card-top">
        <span class="wiki-badge">LV.${formatNumber(enemy.level)}</span>
        <span class="wiki-badge">${escapeHtml(enemy.role)}</span>
        <span class="wiki-badge">${escapeHtml(enemy.biomeName)}</span>
        <span class="wiki-badge">AI: ${escapeHtml(enemy.ai)}</span>
      </div>
      <h2>${escapeHtml(enemy.name)}</h2>
      <div class="wiki-stat-chips">
        <span>HP Gốc: ${formatNumber(enemy.baseStats.maxHp)}</span>
        <span>ATK Gốc: ${formatNumber(enemy.baseStats.atk)}</span>
        <span>DEF Gốc: ${formatNumber(enemy.baseStats.def)}</span>
        <span>Tốc độ: ${formatNumber(enemy.baseStats.spd)}</span>
        <span>Giáp Trắng: ${formatNumber(enemy.baseStats.bleachShield)}</span>
        <span>XP: ${formatNumber(enemy.baseStats.xp)}</span>
        <span>Vàng: ${formatNumber(enemy.baseStats.gold[0])}–${formatNumber(enemy.baseStats.gold[1])}G</span>
      </div>
      <p>
        Hệ bản nguyên: <strong>${escapeHtml(enemy.elementAffinityName ?? "Trung tính")}</strong> ·
        Điểm yếu khắc chế: <strong>${escapeHtml(enemy.elementWeaknessName ?? "Không cố định")}</strong>
      </p>
      ${
        enemy.codex
          ? `<div class="wiki-panel">
              <h3>${escapeHtml(enemy.codex.chapter)} · ${escapeHtml(enemy.codex.title)}</h3>
              <p>${escapeHtml(enemy.codex.lore)}</p>
              <p class="wiki-hint"><strong>Chiến thuật khắc chế:</strong> ${escapeHtml(enemy.codex.weaknessHint)}</p>
            </div>`
          : ""
      }
    </header>

    <div class="wiki-panel">
      <h3>Chỉ Số Scale Theo Bản Đồ</h3>
      ${
        enemy.mapSpawns.length
          ? `<div class="wiki-table-wrap"><table class="wiki-table">
              <thead><tr><th>Bản Đồ</th><th>Cấp</th><th>HP Scale</th><th>ATK Scale</th><th>DEF Scale</th><th>Giáp Trắng</th></tr></thead>
              <tbody>${spawnRows}</tbody>
            </table></div>`
          : `<p class="wiki-muted">Không có điểm spawn cố định.</p>`
      }
    </div>

    <div class="wiki-panel">
      <h3>Bảng Rơi Đồ Xác Thực (${formatNumber(enemy.drops.length)} dòng)</h3>
      <div class="wiki-table-wrap"><table class="wiki-table">
        <thead><tr><th>Bản Đồ</th><th>Vật Phẩm</th><th>Tỉ Lệ</th><th>SL</th><th>Cường Hóa</th><th>Pity Pool</th></tr></thead>
        <tbody>${dropRows || `<tr><td colspan="6">Không có bảng drop trực tiếp.</td></tr>`}</tbody>
      </table></div>
      ${
        enemy.hiddenBossDrops.length
          ? `<div class="wiki-subblock">
              <h4>Cổ Vật Ẩn Độc Quyền Boss</h4>
              <ul class="wiki-list">
                ${enemy.hiddenBossDrops
                  .map((hd) => {
                    const key = `item:${hd.itemId}`;
                    if (!isSpoilerVisible(true, key, opts)) {
                      return `<li>Cổ vật ẩn (${hd.firstClearGuaranteed ? "100% lần đầu · " : ""}${formatPercent(
                        hd.chance
                      )} tái đấu) ${renderRevealButton(key)}</li>`;
                    }
                    return `<li>${renderRouteLink(`item/${hd.itemId}`, escapeHtml(hd.itemName))} — ${
                      hd.firstClearGuaranteed ? "100% lần đầu · " : ""
                    }${formatPercent(hd.chance)} (+${formatNumber(hd.enhanceLevel)})</li>`;
                  })
                  .join("")}
              </ul>
            </div>`
          : ""
      }
    </div>
  </section>`;
}

// =========================================================================
// 3. MAPS & DROPS LIST & DETAIL
// =========================================================================

export function renderMapsPageHtml(catalog: WikiCatalogData, opts: CatalogRenderOptions = {}): string {
  const cards = catalog.maps
    .map((m) => {
      const portalsHtml = m.portals
        .map((p) => renderRouteLink(`map/${p.toMapId}`, `${escapeHtml(p.toMapName)} (Lv.${formatNumber(p.minLevel)}+)`, "wiki-pill-link"))
        .join(" ");

      const bossesHtml = m.bosses
        .map((b) => {
          const key = `enemy:${b.id}`;
          if (!isSpoilerVisible(b.spoiler, key, opts)) {
            return renderRevealButton(key, "[Hiện Boss Hồi V]");
          }
          return renderRouteLink(`enemy/${b.id}`, escapeHtml(b.name), "wiki-pill-link");
        })
        .join(" ");

      return `<article class="wiki-card wiki-map-card" data-map-id="${escapeHtml(
        m.id
      )}" style="border-color:${safeHexColor(m.difficultyTier.color)}">
        <div class="wiki-card-top">
          <span class="wiki-badge" style="color:${safeHexColor(m.difficultyTier.color)}">Tier ${formatNumber(
            m.difficultyTier.rank
          )} · ${escapeHtml(m.difficultyTier.label)}</span>
          <span class="wiki-badge">${m.safeZone ? "Khu An Toàn" : m.isExpansion ? "Bản Đồ Mở Rộng" : "Quần Xã Chính"}</span>
        </div>
        <h3 class="wiki-card-title">${renderRouteLink(`map/${m.id}`, escapeHtml(m.name))}</h3>
        <p class="wiki-card-meta">${escapeHtml(m.subtitle)}</p>
        <div class="wiki-stat-chips">
          <span>Vào: LV.${formatNumber(m.minLevel)}+</span>
          <span>Khuyến nghị: LV.${formatNumber(m.recommendedLevel)}</span>
          ${
            m.enemyLevelRange
              ? `<span>Quái: LV.${formatNumber(m.enemyLevelRange[0])}–${formatNumber(m.enemyLevelRange[1])}</span>`
              : `<span>Quái: 0</span>`
          }
          <span>Trụ: ${formatNumber(m.waypoints.length)}</span>
          <span>Mỏ: ${formatNumber(m.mines.length)}</span>
          <span>Rương: ${formatNumber(m.chests.length)}</span>
        </div>
        ${bossesHtml ? `<div class="wiki-card-meta">Boss: ${bossesHtml}</div>` : ""}
        ${portalsHtml ? `<div class="wiki-card-meta">Cổng nối: ${portalsHtml}</div>` : ""}
        <div class="wiki-card-footer">
          <span>${formatNumber(m.dropRowCount)} dòng drop</span>
          ${renderRouteLink(`map/${m.id}`, "Xem bảng Drop →", "px-btn sm")}
        </div>
      </article>`;
    })
    .join("\n");

  return `<section class="wiki-section" data-wiki-section="maps">
    <header class="wiki-section-header">
      <div>
        <h2>Bản Đồ &amp; Tỉ Lệ Rơi Đồ (${formatNumber(catalog.stats.mapCount)} Bản Đồ)</h2>
        <p class="wiki-section-sub">Dữ liệu đồng bộ 100% từ <code>public/data/map-drops.json</code> (${formatNumber(
          catalog.generatedFrom.mapDropsRowCount
        )} dòng drop, ${formatNumber(catalog.generatedFrom.mapDropsTableCount)} bảng loot, 0 gaps).</p>
      </div>
    </header>
    <div class="wiki-grid">${cards}</div>
  </section>`;
}

export function renderMapDetailHtml(
  catalog: WikiCatalogData,
  mapId: string,
  opts: CatalogRenderOptions = {}
): string {
  const m = catalog.maps.find((entry) => entry.id === mapId);
  if (!m) {
    return `<section class="wiki-section" data-wiki-section="map-detail">
      <h2>Không tìm thấy Bản Đồ</h2>
      <p>Mã bản đồ <code>${escapeHtml(mapId)}</code> không tồn tại.</p>
      ${renderRouteLink("maps", "← Quay lại Bản Đồ", "px-btn sm")}
    </section>`;
  }

  const itemMap = new Map(catalog.items.map((i) => [i.id, i]));
  const enemyMap = new Map(catalog.enemies.map((e) => [e.id, e]));
  const kinds: WikiLootSourceKind[] = ["enemy", "boss", "chest", "mine"];

  const dropSections = kinds
    .map((kind) => {
      const rows = m.drops[kind] ?? [];
      const body = rows
        .map((r) => {
          const itemDef = itemMap.get(r.itemId);
          const enemyDef = kind === "enemy" || kind === "boss" ? enemyMap.get(r.sourceId) : undefined;
          const enemyKey = `enemy:${r.sourceId}`;
          const itemKey = `item:${r.itemId}`;
          const sourceVisible = !enemyDef || isSpoilerVisible(enemyDef.spoiler, enemyKey, opts);
          const itemVisible = isSpoilerVisible(Boolean(itemDef?.spoiler), itemKey, opts);

          const sourceHtml = !sourceVisible
            ? renderRevealButton(enemyKey, "[Hiện Boss/Quái Hồi V]")
            : kind === "enemy" || kind === "boss"
              ? renderRouteLink(`enemy/${r.sourceId}`, escapeHtml(r.sourceName))
              : escapeHtml(r.sourceName);

          const itemHtml = itemVisible
            ? renderRouteLink(`item/${r.itemId}`, escapeHtml(r.itemName))
            : renderRevealButton(itemKey, "[Hiện Spoiler vật phẩm]");

          return `<tr>
            <td>${sourceHtml}</td>
            <td>${itemHtml}</td>
            <td>${escapeHtml(r.guaranteed ? "100%" : formatPercent(r.chance))}</td>
            <td>${escapeHtml(formatQtyRange(r.minQty, r.maxQty))}</td>
            <td>${r.enhanceLevel ? `+${formatNumber(r.enhanceLevel)}` : "—"}</td>
            <td>${escapeHtml(r.pityPoolId ?? "—")}</td>
          </tr>`;
        })
        .join("");

      return `<div class="wiki-panel">
        <h3>${escapeHtml(SOURCE_KIND_LABEL_VI[kind])} (${formatNumber(rows.length)} dòng)</h3>
        ${
          rows.length
            ? `<div class="wiki-table-wrap"><table class="wiki-table">
                <thead><tr><th>Nguồn</th><th>Vật Phẩm</th><th>Tỉ Lệ</th><th>SL</th><th>Cường Hóa</th><th>Pity Pool</th></tr></thead>
                <tbody>${body}</tbody>
              </table></div>`
            : `<p class="wiki-muted">Không có bảng drop cho nguồn này (${m.safeZone ? "Khu An Toàn" : "Trống"}).</p>`
        }
      </div>`;
    })
    .join("");

  const pityHtml = m.pityPoolIds
    .map((pid) => {
      const rule = catalog.lootSystem.pityRules[pid];
      if (!rule) return "";
      return `<li><code>${escapeHtml(pid)}</code>: Soft pity từ lần ${formatNumber(
        rule.softPityStart
      )} (+${formatPercent(rule.softPityStep)}/lần), bảo hiểm cứng lần ${formatNumber(
        rule.hardPity
      )} (${escapeHtml(rule.targetRarityOrItemIds.join(", "))})</li>`;
    })
    .join("");

  return `<section class="wiki-section wiki-detail" data-wiki-section="map-detail" data-map-id="${escapeHtml(m.id)}">
    <div class="wiki-breadcrumb">${renderRouteLink("maps", "← Bản Đồ & Drop")}</div>
    <header class="wiki-detail-header" style="border-color:${safeHexColor(m.difficultyTier.color)}">
      <div class="wiki-card-top">
        <span class="wiki-badge" style="color:${safeHexColor(m.difficultyTier.color)}">Tier ${formatNumber(
          m.difficultyTier.rank
        )} · ${escapeHtml(m.difficultyTier.label)}</span>
        <span class="wiki-badge">Kích thước ${formatNumber(m.size.columns)}×${formatNumber(m.size.rows)}</span>
      </div>
      <h2>${escapeHtml(m.name)}</h2>
      <p>${escapeHtml(m.subtitle)}</p>
      <div class="wiki-stat-chips">
        <span>Cấp tối thiểu: ${formatNumber(m.minLevel)}</span>
        <span>Khuyến nghị: ${formatNumber(m.recommendedLevel)}</span>
        ${
          m.enemyLevelRange
            ? `<span>Quái: LV.${formatNumber(m.enemyLevelRange[0])}–${formatNumber(m.enemyLevelRange[1])}</span>`
            : ""
        }
        <span>Tổng dòng drop: ${formatNumber(m.dropRowCount)}</span>
      </div>
    </header>

    <div class="wiki-detail-grid">
      <div class="wiki-panel">
        <h3>Cổng Dịch Chuyển &amp; Hạ Tầng</h3>
        <p><strong>Cổng nối:</strong> ${
          m.portals
            .map((p) =>
              renderRouteLink(
                `map/${p.toMapId}`,
                `${escapeHtml(p.toMapName)} (Lv.${formatNumber(p.minLevel)}+)`
              )
            )
            .join(", ") || "Không có"
        }</p>
        <p><strong>Trụ Sắc Màu (${formatNumber(m.waypoints.length)}):</strong> ${
          m.waypoints.map((w) => `${escapeHtml(w.name)} (${formatNumber(w.tx)}, ${formatNumber(w.ty)})`).join(" · ") || "Không"
        }</p>
        <p><strong>Mỏ Khoáng (${formatNumber(m.mines.length)}):</strong> ${
          m.mines.map((mn) => `${escapeHtml(mn.label)} (${formatNumber(mn.tx)}, ${formatNumber(mn.ty)})`).join(" · ") || "Không"
        }</p>
        <p><strong>Rương (${formatNumber(m.chests.length)}):</strong> ${
          m.chests.map((c) => escapeHtml(c.label)).join(" · ") || "Không"
        }</p>
      </div>
      <div class="wiki-panel">
        <h3>Đồ Độc Quyền &amp; Bảo Hiểm Pity</h3>
        <p><strong>Độc quyền vùng:</strong> ${
          m.exclusives.length
            ? m.exclusives
                .map((ex) => renderRouteLink(`item/${ex.itemId}`, escapeHtml(ex.itemName), "wiki-pill-link"))
                .join(" ")
            : "Không có"
        }</p>
        ${pityHtml ? `<ul class="wiki-list">${pityHtml}</ul>` : `<p class="wiki-muted">Khu an toàn không có Pity.</p>`}
      </div>
    </div>

    ${dropSections}
  </section>`;
}

// =========================================================================
// 4. CLASSES & WEAPON SKILLS
// =========================================================================

export function renderClassesPageHtml(catalog: WikiCatalogData, opts: CatalogRenderOptions = {}): string {
  const cards = catalog.classes
    .map((cls) => {
      const weaponRows = cls.compatibleWeapons
        .map((w) => {
          const itemKey = `item:${w.weaponId}`;
          if (!isSpoilerVisible(w.spoiler, itemKey, opts)) {
            return `<tr>
              <td colspan="5">Vũ khí ẩn / hậu kỳ (Tier ${formatNumber(w.tier)}) ${renderRevealButton(itemKey)}</td>
            </tr>`;
          }
          return `<tr>
            <td>${renderRouteLink(`item/${w.weaponId}`, escapeHtml(w.weaponName))}</td>
            <td>T${formatNumber(w.tier)}</td>
            <td>${escapeHtml(w.skillName ?? "—")}</td>
            <td>${escapeHtml(w.elementName ?? "—")} ${w.cooldown ? `(${formatNumber(w.cooldown)}s)` : ""}</td>
            <td>${escapeHtml(w.shortDesc ?? "")}</td>
          </tr>`;
        })
        .join("");

      return `<article class="wiki-panel wiki-class-card" data-class-id="${escapeHtml(
        cls.id
      )}" style="border-color:${safeHexColor(cls.accent)}">
        <div class="wiki-card-top">
          <span class="wiki-badge" style="color:${safeHexColor(cls.accent)}">${escapeHtml(cls.name)}</span>
          <span class="wiki-badge">${escapeHtml(cls.role)}</span>
          <span class="wiki-badge">${escapeHtml(cls.weaponType)}</span>
        </div>
        <h3>${escapeHtml(cls.vnName)}</h3>
        <div class="wiki-stat-chips">
          <span>HP ${formatNumber(cls.baseStats.hp)}${cls.statGrowth ? ` (+${cls.statGrowth.hp}/cấp)` : ""}</span>
          <span>ATK ${formatNumber(cls.baseStats.atk)}${cls.statGrowth ? ` (+${cls.statGrowth.atk}/cấp)` : ""}</span>
          <span>DEF ${formatNumber(cls.baseStats.def)}${cls.statGrowth ? ` (+${cls.statGrowth.def}/cấp)` : ""}</span>
          <span>SPD ${formatNumber(cls.baseStats.spd)}</span>
          <span>CRIT ${formatNumber(cls.baseStats.crit)}%${cls.statGrowth ? ` (+${cls.statGrowth.crit}%/cấp)` : ""} (×${formatNumber(cls.baseStats.critMult)})</span>
          <span>Đánh ${formatNumber(cls.baseStats.atkCooldown)}s · [E] ${formatNumber(cls.baseStats.skillCooldown)}s · Dash ${formatNumber(cls.baseStats.dashCooldown)}s</span>
          ${
            cls.resource
              ? `<span style="border-color:${safeHexColor(cls.resource.color)};color:${safeHexColor(cls.resource.color)}">${escapeHtml(cls.resource.name)} (${escapeHtml(cls.resource.shortTag)}) ${formatNumber(cls.resource.max)}${cls.resource.perLevel ? ` (+${formatNumber(cls.resource.perLevel)}/cấp)` : ""} · +${formatNumber(cls.resource.regenPerSec)}/s (trễ ${formatNumber(cls.resource.regenDelay)}s) · Chạy ${formatNumber(cls.resource.costs.sprintPerSec)}/s · Dash ${formatNumber(cls.resource.costs.dash)} · Tụ ${formatNumber(cls.resource.costs.charge)} · [E] ${formatNumber(cls.resource.costs.skillE)}${cls.resource.costs.skillE2 > 0 ? ` · [E2] ${formatNumber(cls.resource.costs.skillE2)}` : ""}</span>`
              : ""
          }
          ${
            cls.resource
              ? `<span>Nộ [Q]: LMB +${formatNumber(cls.resource.overdriveGain.lmb)}% · [E] +${formatNumber(cls.resource.overdriveGain.skillE)}% · ${escapeHtml(cls.resource.overdriveGain.specialDesc)}%</span>`
              : ""
          }
        </div>
        <p><strong>Vũ khí khởi đầu:</strong> ${renderRouteLink(
          `item/${cls.starterWeaponId}`,
          escapeHtml(cls.starterWeaponName)
        )}</p>
        <div class="wiki-skills-grid">
          ${
            cls.passive
              ? `<div><strong>Nội Tại — ${escapeHtml(cls.passive.name)}:</strong> ${escapeHtml(cls.passive.desc)}</div>`
              : ""
          }
          <div><strong>LMB — ${escapeHtml(cls.skills.lmb.name)}:</strong> ${escapeHtml(cls.skills.lmb.desc)}</div>
          <div><strong>Tụ Lực — ${escapeHtml(cls.skills.charge.name)}:</strong> ${escapeHtml(
            cls.skills.charge.desc
          )}</div>
          <div><strong>[E] — ${escapeHtml(cls.skills.skill.name)}:</strong> ${escapeHtml(cls.skills.skill.desc)}</div>
          <div><strong>Tuyệt Kỹ [Q] — ${escapeHtml(cls.skills.ult.name)}:</strong> ${escapeHtml(
            cls.skills.ult.desc
          )}</div>
        </div>
        <h4>Vũ Khí Khớp Class &amp; Kỹ Năng [E] (${formatNumber(cls.compatibleWeapons.length)})</h4>
        <div class="wiki-table-wrap"><table class="wiki-table">
          <thead><tr><th>Vũ Khí</th><th>Tier</th><th>Kỹ Năng [E]</th><th>Hệ / CD</th><th>Mô Tả</th></tr></thead>
          <tbody>${weaponRows}</tbody>
        </table></div>
      </article>`;
    })
    .join("\n");

  return `<section class="wiki-section" data-wiki-section="classes">
    <header class="wiki-section-header">
      <div>
        <h2>${formatNumber(catalog.classes.length)} Hệ Nhân Vật (Class) &amp; ${formatNumber(catalog.stats.weaponSkillCount)} Kỹ Năng Vũ Khí [E]</h2>
        <p class="wiki-section-sub">Chỉ số nền tảng theo Power Budget MMORPG, tăng trưởng theo cấp, Nội Tại, bộ 4 kỹ năng và toàn bộ kỹ năng vũ khí [E] tương thích.</p>
      </div>
    </header>
    <div class="wiki-stack">${cards}</div>
  </section>`;
}

// =========================================================================
// 5. ELEMENTS & 28+1 REACTIONS
// =========================================================================

export function renderElementsPageHtml(catalog: WikiCatalogData, _opts: CatalogRenderOptions = {}): string {
  const elCards = catalog.elements
    .map(
      (el) => `<article class="wiki-card" style="border-color:${safeHexColor(el.color)}">
        <div class="wiki-card-top">
          <span class="wiki-badge" style="color:${safeHexColor(el.color)}">${escapeHtml(el.shortLabel)}</span>
          <span class="wiki-badge">${el.isPrism ? "Tối Thượng" : "Khảm +5"}</span>
        </div>
        <h3>${escapeHtml(el.name)}</h3>
        <p class="wiki-card-meta">${escapeHtml(el.role)}</p>
        <p>${escapeHtml(el.mechanic)}</p>
        ${
          el.pigmentId
            ? `<p class="wiki-card-meta">Bột Sắc Tố: ${renderRouteLink(
                `item/${el.pigmentId}`,
                escapeHtml(el.pigmentName ?? el.pigmentId)
              )}${el.infuseBonusDesc ? ` (${escapeHtml(el.infuseBonusDesc)})` : ""}</p>`
            : ""
        }
      </article>`
    )
    .join("");

  const original = catalog.reactions.filter((r) => r.group === "original");
  const expanded = catalog.reactions.filter((r) => r.group === "expanded");
  const prism = catalog.prismRefraction;

  const renderReactionRows = (list: WikiReactionEntry[]) =>
    list
      .map(
        (r) => `<tr>
          <td><strong style="color:${safeHexColor(r.color)}">${escapeHtml(r.vnName)}</strong><br><small>${escapeHtml(
            r.enName
          )}</small></td>
          <td>${escapeHtml(r.elementNames[0])} + ${escapeHtml(r.elementNames[1])}</td>
          <td>${formatNumber(r.atkMult)}× ATK</td>
          <td>${formatNumber(r.radiusPx)}px</td>
          <td>${escapeHtml(r.summary)}</td>
        </tr>`
      )
      .join("");

  return `<section class="wiki-section" data-wiki-section="elements">
    <header class="wiki-section-header">
      <div>
        <h2>9 Nguyên Tố &amp; Ma Trận Phản Ứng (28 Cặp + Khúc Xạ Lăng Kính)</h2>
        <p class="wiki-section-sub">Áp 2 Ấn nguyên tố khác nhau lên mục tiêu để kích nổ phản ứng. Riêng Lăng Kính (Prism) kích hoạt phản ứng đỉnh mà không xóa Ấn gốc.</p>
      </div>
    </header>
    <div class="wiki-grid">${elCards}</div>

    <div class="wiki-panel">
      <h3>6 Phản Ứng Gốc</h3>
      <div class="wiki-table-wrap"><table class="wiki-table">
        <thead><tr><th>Phản Ứng</th><th>Cặp Nguyên Tố</th><th>Hệ Số</th><th>Bán Kính</th><th>Hiệu Ứng</th></tr></thead>
        <tbody>${renderReactionRows(original)}</tbody>
      </table></div>
    </div>

    <div class="wiki-panel">
      <h3>22 Phản Ứng Mở Rộng (Hư Không · Sắc Độ · Gió · Chấn Động)</h3>
      <div class="wiki-table-wrap"><table class="wiki-table">
        <thead><tr><th>Phản Ứng</th><th>Cặp Nguyên Tố</th><th>Hệ Số</th><th>Bán Kính</th><th>Hiệu Ứng</th></tr></thead>
        <tbody>${renderReactionRows(expanded)}</tbody>
      </table></div>
    </div>

    <div class="wiki-panel" style="border-color:${safeHexColor(prism.rule.color)}">
      <h3>Quy Tắc Đặc Biệt: ${escapeHtml(prism.rule.vnName)} (${formatNumber(prism.boltCount)} Tia Khúc Xạ)</h3>
      <p>${escapeHtml(prism.rule.summary)}</p>
      <div class="wiki-table-wrap"><table class="wiki-table">
        <thead><tr><th>Ấn Gốc</th><th>Ghép Cặp Tối Ưu</th><th>Phản Ứng Kích Hoạt</th></tr></thead>
        <tbody>
          ${prism.peakPartners
            .map(
              (p) => `<tr>
                <td>${escapeHtml(p.elementName)}</td>
                <td>${escapeHtml(p.partnerName)}</td>
                <td>${escapeHtml(p.reactionName)}</td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table></div>
    </div>
  </section>`;
}

// =========================================================================
// 6. FORGE MATRIX (RECIPES + ENHANCE + INFUSION + FATE RNG)
// =========================================================================

export function renderForgePageHtml(catalog: WikiCatalogData, opts: CatalogRenderOptions = {}): string {
  const itemMap = new Map(catalog.items.map((i) => [i.id, i]));
  const recipeRows = catalog.forge.recipes
    .map((rec) => {
      const recKey = `recipe:${rec.id}`;
      if (!isSpoilerVisible(rec.spoiler, recKey, opts)) {
        return `<tr>
          <td colspan="5">
            <span class="wiki-badge wiki-badge-spoiler">SPOILER · ${escapeHtml(
              rec.spoilerReason ?? "Công thức ẩn"
            )}</span>
            ${renderRevealButton(recKey)}
          </td>
        </tr>`;
      }
      const matsHtml = rec.materials
        .map((m) => {
          const matDef = itemMap.get(m.defId);
          const matKey = `item:${m.defId}`;
          if (!isSpoilerVisible(Boolean(matDef?.spoiler), matKey, opts)) {
            return `${renderRevealButton(matKey, "[Hiện Spoiler NL]")} ×${formatNumber(m.qty)}`;
          }
          return `${renderRouteLink(`item/${m.defId}`, escapeHtml(m.itemName))} ×${formatNumber(m.qty)}`;
        })
        .join(", ");
      return `<tr>
        <td>${renderRouteLink(`item/${rec.resultDefId}`, escapeHtml(rec.resultName))} (T${formatNumber(
          rec.resultTier
        )})</td>
        <td>${formatNumber(rec.goldCost)} G</td>
        <td>${rec.requiredLevel ? `LV.${formatNumber(rec.requiredLevel)}+` : "—"}</td>
        <td>${matsHtml}</td>
        <td>${escapeHtml(rec.unlockHint ?? rec.desc)}</td>
      </tr>`;
    })
    .join("");

  const enhanceRows = catalog.forge.enhancement.levels
    .map((lv) => {
      const mats = lv.materials
        .map((m) => `${renderRouteLink(`item/${m.defId}`, escapeHtml(m.itemName))} ×${formatNumber(m.qty)}`)
        .join(", ");
      return `<tr>
        <td><strong>+${formatNumber(lv.level)}</strong></td>
        <td>${formatNumber(lv.goldCost)} G</td>
        <td>${formatNumber(lv.baseRate)}%${
          lv.catalystEligible ? ` (+${formatNumber(lv.catalystBonusPct)}% Xúc Tác)` : ""
        }</td>
        <td>${lv.failPityGain > 0 ? `+${formatNumber(lv.failPityGain)}% Pity` : "100% An toàn"}</td>
        <td>${mats}</td>
        <td>${escapeHtml(lv.milestoneSummary ?? "—")}</td>
      </tr>`;
    })
    .join("");

  const infusionRows = catalog.forge.infusion.elements
    .map(
      (inf) => `<tr>
        <td><strong style="color:${safeHexColor(inf.color)}">${escapeHtml(inf.elementName)}</strong></td>
        <td>${renderRouteLink(`item/${inf.pigmentId}`, escapeHtml(inf.pigmentName))}</td>
        <td>${escapeHtml(inf.bonusHint)}</td>
      </tr>`
    )
    .join("");

  const fateRows = catalog.forge.fateForge.tiers
    .map(
      (tier) => `<tr>
        <td>3× ${escapeHtml(tier.sacrificeRarityLabel)} + ${formatNumber(tier.goldCost)}G</td>
        <td>${tier.odds.map((o) => `${escapeHtml(o.label)}: <strong>${formatNumber(o.chance)}%</strong>`).join(" · ")}</td>
      </tr>`
    )
    .join("");

  return `<section class="wiki-section" data-wiki-section="forge">
    <header class="wiki-section-header">
      <div>
        <h2>Ma Trận Lò Rèn Lăng Kính</h2>
        <p class="wiki-section-sub">Toàn bộ ${formatNumber(
          catalog.forge.recipes.length
        )} công thức chế tạo, bảng cường hóa +0→+10 không vỡ đồ, khảm 8 Sắc Tố (+5) và Lò Rèn Vận Mệnh.</p>
      </div>
    </header>

    <div class="wiki-panel">
      <h3>1. Cường Hóa An Toàn +0 → +${formatNumber(catalog.forge.enhancement.maxLevel)}</h3>
      <p>Xúc tác ${renderRouteLink(
        `item/${catalog.forge.enhancement.catalystShardId}`,
        escapeHtml(catalog.forge.enhancement.catalystShardName)
      )} (×${formatNumber(catalog.forge.enhancement.catalystShardCost)} → +${formatNumber(
        catalog.forge.enhancement.catalystBonusPct
      )}% tỉ lệ thành công từ +4).</p>
      <div class="wiki-table-wrap"><table class="wiki-table">
        <thead><tr><th>Cấp</th><th>Vàng</th><th>Tỉ Lệ Gốc</th><th>Bảo Hiểm Trượt</th><th>Nguyên Liệu</th><th>Đột Phá</th></tr></thead>
        <tbody>${enhanceRows}</tbody>
      </table></div>
    </div>

    <div class="wiki-detail-grid">
      <div class="wiki-panel">
        <h3>2. Khảm 8 Sắc Tố (Mở ở +${formatNumber(catalog.forge.infusion.requiredEnhanceLevel)})</h3>
        <p>Chi phí mỗi lần nhuộm: <strong>${formatNumber(catalog.forge.infusion.goldCost)} G</strong> + 1 Bột Sắc Tố.</p>
        <div class="wiki-table-wrap"><table class="wiki-table">
          <thead><tr><th>Nguyên Tố</th><th>Bột Sắc Tố</th><th>Thưởng Chỉ Số</th></tr></thead>
          <tbody>${infusionRows}</tbody>
        </table></div>
      </div>

      <div class="wiki-panel">
        <h3>3. Lò Rèn Vận Mệnh &amp; Xúc Xắc Đổi Mệnh</h3>
        <p>Hiến tế đúng ${formatNumber(catalog.forge.fateForge.sacrificeCount)} trang bị thường + ${formatNumber(
          catalog.forge.fateForge.goldCost
        )}G (không nhận đồ Độc Lạ, Bí Ẩn, Theo Mùa hoặc đang mặc).</p>
        <div class="wiki-table-wrap"><table class="wiki-table">
          <thead><tr><th>Đầu Vào Trung Bình</th><th>Tỉ Lệ Phẩm Chất Nhận Được</th></tr></thead>
          <tbody>${fateRows}</tbody>
        </table></div>
        <p class="wiki-card-meta">Reroll dòng phụ: ${renderRouteLink(
          `item/${catalog.forge.fateForge.fateDieItemId}`,
          escapeHtml(catalog.forge.fateForge.fateDieItemName)
        )} — ${escapeHtml(catalog.forge.fateForge.fateDieDesc)}</p>
      </div>
    </div>

    <div class="wiki-panel">
      <h3>4. Công Thức Chế Tạo (${formatNumber(catalog.forge.recipes.length)})</h3>
      <div class="wiki-table-wrap"><table class="wiki-table">
        <thead><tr><th>Thành Phẩm</th><th>Vàng</th><th>Cấp</th><th>Nguyên Liệu</th><th>Ghi Chú</th></tr></thead>
        <tbody>${recipeRows}</tbody>
      </table></div>
    </div>
  </section>`;
}

// =========================================================================
// 7. QUESTS
// =========================================================================

export function renderQuestsPageHtml(catalog: WikiCatalogData, opts: CatalogRenderOptions = {}): string {
  const filter = opts.activeFilter ?? "all";
  const filtered = catalog.quests.filter((q) => {
    if (filter === "main" && q.category !== "main") return false;
    if (filter === "side" && q.category !== "side") return false;
    if (filter === "bounty" && q.category !== "bounty") return false;
    return true;
  });

  const filters = [
    { id: "all", label: `Tất Cả (${formatNumber(catalog.quests.length)})` },
    { id: "main", label: "Cốt Truyện (5 Hồi)" },
    { id: "side", label: "Phụ Tuyến" },
    { id: "bounty", label: "Truy Nã Lặp" },
  ];

  const cards = filtered
    .map((q) => {
      const questKey = `quest:${q.id}`;
      if (!isSpoilerVisible(q.spoiler, questKey, opts)) {
        return renderMaskedCard(questKey, q.chapter ?? "Hồi V", q.spoilerReason);
      }
      const objHtml = q.objectives
        .map((obj) => {
          const target =
            obj.kind === "kill_enemy" && obj.targetId
              ? ` (${renderRouteLink(`enemy/${obj.targetId}`, escapeHtml(obj.targetName ?? obj.targetId))})`
              : "";
          return `<li>${escapeHtml(obj.label)} ×${formatNumber(obj.required)}${target}</li>`;
        })
        .join("");

      const rewardItemsHtml = q.rewards.items
        .map((it) => `${renderRouteLink(`item/${it.defId}`, escapeHtml(it.itemName))} ×${formatNumber(it.qty)}`)
        .join(", ");
      const classRewardHtml = q.rewards.classRewards
        .map(
          (cr) =>
            `Vũ khí theo Class: ${Object.entries(cr.byClass)
              .map(([cid, info]) => `${escapeHtml(CLASS_LABEL_VI[cid as WikiClassId] ?? cid)}: ${renderRouteLink(`item/${info.itemId}`, escapeHtml(info.itemName))}`)
              .join(" / ")}`
        )
        .join("<br>");

      return `<article class="wiki-card wiki-quest-card" data-quest-id="${escapeHtml(q.id)}">
        <div class="wiki-card-top">
          <span class="wiki-badge">${escapeHtml(q.chapter ?? q.category.toUpperCase())}</span>
          ${q.recommendedLevel ? `<span class="wiki-badge">LV.${formatNumber(q.recommendedLevel)}+</span>` : ""}
          ${q.repeatable ? `<span class="wiki-badge">Lặp lại</span>` : ""}
        </div>
        <h3>${escapeHtml(q.title)}</h3>
        <p class="wiki-card-meta">NPC: ${escapeHtml(q.giverNpcName)}${
          q.prereqQuestTitle ? ` · Yêu cầu trước: ${escapeHtml(q.prereqQuestTitle)}` : ""
        }</p>
        <p>${escapeHtml(q.summary)}</p>
        <ul class="wiki-list">${objHtml}</ul>
        <div class="wiki-card-meta">
          <strong>Thưởng:</strong> ${formatNumber(q.rewards.gold)} G · ${formatNumber(q.rewards.xp)} XP${
            rewardItemsHtml ? ` · ${rewardItemsHtml}` : ""
          }
          ${classRewardHtml ? `<div>${classRewardHtml}</div>` : ""}
        </div>
      </article>`;
    })
    .join("\n");

  return `<section class="wiki-section" data-wiki-section="quests">
    <header class="wiki-section-header">
      <div>
        <h2>Nhiệm Vụ (${formatNumber(catalog.stats.questCount)})</h2>
        <p class="wiki-section-sub">Chuỗi nhiệm vụ Cốt Truyện 5 Hồi, 4 tuyến Phụ Tuyến theo NPC và 3 nhiệm vụ Truy Nã lặp lại.</p>
      </div>
    </header>
    <div class="wiki-filter-bar">
      ${filters
        .map(
          (f) =>
            `<button type="button" class="px-btn sm ${filter === f.id ? "active" : ""}" data-wiki-filter="${escapeHtml(
              f.id
            )}" data-wiki-route="${escapeHtml(`#quests?filter=${f.id}`)}">${escapeHtml(f.label)}</button>`
        )
        .join("")}
    </div>
    <div class="wiki-grid">${cards}</div>
  </section>`;
}

// =========================================================================
// 8. LORE & TRIAL SHRINES
// =========================================================================

export function renderLorePageHtml(catalog: WikiCatalogData, opts: CatalogRenderOptions = {}): string {
  const tabletCards = catalog.lore.tablets
    .map((tab) => {
      const key = `lore:${tab.id}`;
      if (!isSpoilerVisible(tab.spoiler, key, opts)) {
        return renderMaskedCard(key, tab.chapter, tab.spoilerReason);
      }
      return `<article class="wiki-panel" data-lore-id="${escapeHtml(tab.id)}" style="border-color:${safeHexColor(
        tab.accent
      )}">
        <div class="wiki-card-top">
          <span class="wiki-badge">${escapeHtml(tab.chapter)}</span>
          <span class="wiki-badge">${renderRouteLink(`map/${tab.biome}`, escapeHtml(tab.biomeName))} (${formatNumber(
            tab.tx
          )}, ${formatNumber(tab.ty)})</span>
        </div>
        <h3>${escapeHtml(tab.title)}</h3>
        <p class="wiki-card-meta">Tác giả: ${escapeHtml(tab.author)}</p>
        <blockquote class="wiki-quote">${escapeHtml(tab.excerpt)}</blockquote>
        ${tab.body.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
        <div class="wiki-card-meta">
          <strong>Phần thưởng giải mã:</strong> ${formatNumber(tab.rewardXp)} XP · ${formatNumber(tab.rewardGold)} G${
            tab.rewardItem
              ? ` · ${renderRouteLink(`item/${tab.rewardItem.defId}`, escapeHtml(tab.rewardItem.itemName))} ×${formatNumber(
                  tab.rewardItem.qty
                )}`
              : ""
          }
        </div>
      </article>`;
    })
    .join("");

  const shrineCards = catalog.lore.trialShrines
    .map((sh) => {
      const key = `trial:${sh.id}`;
      if (!isSpoilerVisible(sh.spoiler, key, opts)) {
        return renderMaskedCard(key, sh.biomeName, sh.spoilerReason);
      }
      return `<article class="wiki-card" data-trial-id="${escapeHtml(sh.id)}">
        <div class="wiki-card-top">
          <span class="wiki-badge">${renderRouteLink(`map/${sh.biome}`, escapeHtml(sh.biomeName))} (${formatNumber(
            sh.tx
          )}, ${formatNumber(sh.ty)})</span>
          <span class="wiki-badge">${formatNumber(sh.durationSec)}s</span>
        </div>
        <h3>${escapeHtml(sh.title)}</h3>
        <p>${escapeHtml(sh.description)}</p>
        <div class="wiki-card-meta">Thưởng: ${formatNumber(sh.rewardGold)} G · ${formatNumber(sh.rewardXp)} XP</div>
      </article>`;
    })
    .join("");

  const codexCards = catalog.lore.bossCodex
    .map((c) => {
      const key = `enemy:${c.enemyId}`;
      if (!isSpoilerVisible(c.spoiler, key, opts)) {
        return renderMaskedCard(key, c.chapter, "Hồ sơ Thủ Lĩnh Hồi V");
      }
      return `<article class="wiki-card">
        <div class="wiki-card-top">
          <span class="wiki-badge">${escapeHtml(c.chapter)}</span>
          <span class="wiki-badge">${escapeHtml(c.biomeLabel)}</span>
        </div>
        <h3>${renderRouteLink(`enemy/${c.enemyId}`, escapeHtml(c.name))}</h3>
        <p>${escapeHtml(c.lore)}</p>
        <p class="wiki-hint">${escapeHtml(c.weaknessHint)}</p>
      </article>`;
    })
    .join("");

  return `<section class="wiki-section" data-wiki-section="lore">
    <header class="wiki-section-header">
      <div>
        <h2>${escapeHtml(catalog.lore.prologue.headline)} — ${formatNumber(
          catalog.stats.loreTabletCount
        )} Bia Ký &amp; ${formatNumber(catalog.stats.trialShrineCount)} Bệ Thử Thách</h2>
        <p class="wiki-section-sub">${escapeHtml(catalog.lore.prologue.worldName)}</p>
      </div>
    </header>
    <div class="wiki-panel">
      <h3>Khúc Dạo Đầu Thế Giới</h3>
      ${catalog.lore.prologue.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
    </div>
    <h3>8 Bia Ký Cổ Xưa</h3>
    <div class="wiki-stack">${tabletCards}</div>
    <h3>4 Bệ Thử Thách Đơn</h3>
    <div class="wiki-grid">${shrineCards}</div>
    <h3>Biên Niên Thủ Lĩnh</h3>
    <div class="wiki-grid">${codexCards}</div>
  </section>`;
}

// =========================================================================
// UNIFIED ROUTE DISPATCHER & DOM MOUNT HELPER
// =========================================================================

function parseRouteString(route: string): { section: string; param: string; filter?: string } {
  const rawClean = route.replace(/^#/, "").trim() || "items";
  const qIdx = rawClean.indexOf("?");
  const pathPart = (qIdx >= 0 ? rawClean.slice(0, qIdx) : rawClean).replace(/^\/+|\/+$/g, "") || "items";
  const slashIdx = pathPart.indexOf("/");
  const section = slashIdx >= 0 ? pathPart.slice(0, slashIdx) : pathPart;
  let param = slashIdx >= 0 ? pathPart.slice(slashIdx + 1) : "";
  if (param) {
    try {
      param = decodeURIComponent(param);
    } catch {
      // Keep raw segment if malformed percent encoding is passed in hash.
    }
  }
  let filter: string | undefined;
  if (qIdx >= 0) {
    const params = new URLSearchParams(rawClean.slice(qIdx + 1));
    filter = params.get("filter") ?? undefined;
  }
  return { section, param, filter };
}

export function renderCatalogRouteHtml(
  catalog: WikiCatalogData,
  route: string,
  opts: CatalogRenderOptions = {}
): string {
  const { section, param, filter } = parseRouteString(route);
  const effectiveOpts = filter && !opts.activeFilter ? { ...opts, activeFilter: filter } : opts;

  switch (section) {
    case "items":
      return param ? renderItemDetailHtml(catalog, param, effectiveOpts) : renderItemsPageHtml(catalog, effectiveOpts);
    case "item":
      return renderItemDetailHtml(catalog, param, effectiveOpts);
    case "enemies":
      return param ? renderEnemyDetailHtml(catalog, param, effectiveOpts) : renderEnemiesPageHtml(catalog, effectiveOpts);
    case "enemy":
      return renderEnemyDetailHtml(catalog, param, effectiveOpts);
    case "maps":
      return param ? renderMapDetailHtml(catalog, param, effectiveOpts) : renderMapsPageHtml(catalog, effectiveOpts);
    case "map":
      return renderMapDetailHtml(catalog, param, effectiveOpts);
    case "classes":
    case "class":
    case "skills":
      return renderClassesPageHtml(catalog, effectiveOpts);
    case "elements":
    case "reactions":
      return renderElementsPageHtml(catalog, effectiveOpts);
    case "forge":
    case "recipes":
      return renderForgePageHtml(catalog, effectiveOpts);
    case "quests":
    case "quest":
      return renderQuestsPageHtml(catalog, effectiveOpts);
    case "lore":
    case "trials":
      return renderLorePageHtml(catalog, effectiveOpts);
    default:
      return `<section class="wiki-section">
        <h2>Không tìm thấy trang danh mục</h2>
        <p>Đường dẫn <code>${escapeHtml(param ? `${section}/${param}` : section)}</code> không nằm trong 8 mục dữ liệu tự động.</p>
        ${renderRouteLink("items", "Xem Kho Vật Phẩm", "px-btn sm")}
      </section>`;
  }
}

interface MountedState {
  catalog: WikiCatalogData;
  route: string;
  options: CatalogRenderOptions;
  revealed: Set<string>;
  filter: string;
}

const mountedStates = new WeakMap<HTMLElement, MountedState>();

function findAttrTarget(start: EventTarget | null, attr: string): HTMLElement | null {
  let node = start as { getAttribute?: (name: string) => string | null; parentElement?: unknown } | null;
  while (node && typeof node.getAttribute === "function") {
    if (node.getAttribute(attr) !== null) return node as HTMLElement;
    node = (node.parentElement ?? null) as typeof node;
  }
  return null;
}

export function mountCatalogRoute(
  container: HTMLElement,
  catalog: WikiCatalogData,
  route: string,
  options: CatalogRenderOptions = {}
): void {
  const prev = mountedStates.get(container);
  const revealed = new Set<string>(prev?.revealed ?? []);
  if (options.revealedSpoilers) {
    for (const key of options.revealedSpoilers) revealed.add(key);
  }
  const sameRoute = prev?.route === route;
  const state: MountedState = {
    catalog,
    route,
    options,
    revealed,
    filter: options.activeFilter ?? (sameRoute ? prev?.filter ?? "all" : "all"),
  };
  mountedStates.set(container, state);

  const renderNow = () => {
    container.innerHTML = renderCatalogRouteHtml(state.catalog, state.route, {
      ...state.options,
      activeFilter: state.filter,
      revealedSpoilers: state.revealed,
    });
  };
  renderNow();

  if (!prev) {
    container.addEventListener("click", (event: Event) => {
      const current = mountedStates.get(container);
      if (!current) return;

      const revealBtn = findAttrTarget(event.target, "data-wiki-reveal");
      if (revealBtn) {
        const key = revealBtn.getAttribute("data-wiki-reveal");
        if (key) {
          event.preventDefault();
          current.revealed.add(key);
          current.options.onRevealSpoiler?.(key);
          container.innerHTML = renderCatalogRouteHtml(current.catalog, current.route, {
            ...current.options,
            activeFilter: current.filter,
            revealedSpoilers: current.revealed,
          });
        }
        return;
      }

      const filterBtn = findAttrTarget(event.target, "data-wiki-filter");
      if (filterBtn) {
        const nextFilter = filterBtn.getAttribute("data-wiki-filter");
        if (nextFilter) {
          event.preventDefault();
          current.filter = nextFilter;
          container.innerHTML = renderCatalogRouteHtml(current.catalog, current.route, {
            ...current.options,
            activeFilter: current.filter,
            revealedSpoilers: current.revealed,
          });
        }
        return;
      }

      const routeLink = findAttrTarget(event.target, "data-wiki-route");
      if (routeLink) {
        const targetRoute = routeLink.getAttribute("data-wiki-route");
        if (targetRoute) {
          event.preventDefault();
          if (current.options.onNavigate) {
            current.options.onNavigate(targetRoute);
          } else if (typeof window !== "undefined" && window.location) {
            window.location.hash = `#${targetRoute}`;
          } else {
            mountCatalogRoute(container, current.catalog, targetRoute, current.options);
          }
        }
      }
    });
  }
}

export type CatalogSectionId =
  | "items"
  | "enemies"
  | "maps"
  | "classes"
  | "elements"
  | "forge"
  | "quests"
  | "lore";

export interface CatalogAdapterRouteLike {
  section?: string;
  id?: string;
  slug?: string;
  query?: Record<string, string>;
}

export interface CatalogAdapterContextLike {
  route?: CatalogAdapterRouteLike;
  catalog: unknown;
  catalogLoaded?: boolean;
  catalogError?: string | null;
  showSpoilers: boolean;
  revealedSpoilerIds?: ReadonlySet<string>;
  escapeHtml?: (value: unknown) => string;
}

export interface CatalogRendererAdapter {
  renderSection: (section: CatalogSectionId, ctx: CatalogAdapterContextLike) => string;
  renderItemDetail: (itemId: string, ctx: CatalogAdapterContextLike) => string;
  renderEnemyDetail: (enemyId: string, ctx: CatalogAdapterContextLike) => string;
  renderMapDetail: (mapId: string, ctx: CatalogAdapterContextLike) => string;
}

function renderCatalogUnavailableHtml(ctx: CatalogAdapterContextLike): string {
  if (ctx.catalogLoaded === false) {
    return `<section class="wiki-section"><div class="wiki-panel">Đang tải dữ liệu bách khoa toàn thư...</div></section>`;
  }
  const errMsg = ctx.catalogError ? ` (${escapeHtml(ctx.catalogError)})` : "";
  return `<section class="wiki-section"><div class="wiki-panel"><div class="wiki-notice is-warn">Chưa có dữ liệu <code>wiki-catalog.json</code>${errMsg}.</div></div></section>`;
}

function buildOptionsFromContext(ctx: CatalogAdapterContextLike): CatalogRenderOptions {
  const query = ctx.route?.query;
  const activeFilter = query?.filter ?? query?.rarity ?? query?.act ?? undefined;
  return {
    showSpoilers: Boolean(ctx.showSpoilers),
    revealedSpoilers: ctx.revealedSpoilerIds,
    activeFilter,
  };
}

/**
 * Returns an adapter structurally matching `p6-shell`'s `WikiCatalogRendererAdapter`
 * so `wikiApp` can delegate all 8 catalog sections and 3 detail routes seamlessly.
 */
export function createCatalogRendererAdapter(): CatalogRendererAdapter {
  return {
    renderSection(section, ctx) {
      if (!ctx.catalog || typeof ctx.catalog !== "object") {
        return renderCatalogUnavailableHtml(ctx);
      }
      return renderCatalogRouteHtml(ctx.catalog as WikiCatalogData, section, buildOptionsFromContext(ctx));
    },
    renderItemDetail(itemId, ctx) {
      if (!ctx.catalog || typeof ctx.catalog !== "object") {
        return renderCatalogUnavailableHtml(ctx);
      }
      return renderItemDetailHtml(ctx.catalog as WikiCatalogData, itemId, buildOptionsFromContext(ctx));
    },
    renderEnemyDetail(enemyId, ctx) {
      if (!ctx.catalog || typeof ctx.catalog !== "object") {
        return renderCatalogUnavailableHtml(ctx);
      }
      return renderEnemyDetailHtml(ctx.catalog as WikiCatalogData, enemyId, buildOptionsFromContext(ctx));
    },
    renderMapDetail(mapId, ctx) {
      if (!ctx.catalog || typeof ctx.catalog !== "object") {
        return renderCatalogUnavailableHtml(ctx);
      }
      return renderMapDetailHtml(ctx.catalog as WikiCatalogData, mapId, buildOptionsFromContext(ctx));
    },
  };
}
