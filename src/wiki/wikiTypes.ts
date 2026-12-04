/**
 * Shared TypeScript contracts for the PIXTEL 16-bit Wiki Shell (`/wiki`).
 * Designed so auto-generated catalogs (`renderCatalogPages`), authored guides (`guidesData`),
 * and API-backed live pages (`livePages` / `wikiLinks`) plug into `wikiApp` cleanly without tight coupling.
 */

export type WikiNavCategoryId =
  | "home"
  | "items"
  | "enemies"
  | "maps"
  | "classes"
  | "elements"
  | "forge"
  | "quests"
  | "lore"
  | "guides"
  | "codes"
  | "events"
  | "leaderboard"
  | "changelog";

export type WikiRouteSection =
  | WikiNavCategoryId
  | "item"
  | "enemy"
  | "map"
  | "guide";

export interface WikiRoute {
  /** Normalized route section (`item`, `enemy`, `map`, `guide` for detail views; otherwise category id). */
  section: WikiRouteSection;
  /** Parent category highlighted in the sidebar. */
  navCategory: WikiNavCategoryId;
  /** Entity ID for `#item/<id>`, `#enemy/<id>`, or `#map/<id>`. */
  id?: string;
  /** Guide slug for `#guide/<slug>`. */
  slug?: string;
  /** Optional query parameters parsed from hash (e.g. `#items?rarity=epic`). */
  query: Record<string, string>;
  /** Raw input hash string. */
  rawHash: string;
  /** Canonical normalized hash starting with `#` (e.g. `#home`, `#item/wpn_starter`). */
  normalizedHash: string;
}

export interface WikiSidebarItem {
  id: WikiNavCategoryId;
  label: string;
  shortLabel?: string;
  icon: string;
  hash: string;
  group: "overview" | "encyclopedia" | "guides" | "live";
  description?: string;
}

export type WikiEntryKind =
  | "item"
  | "enemy"
  | "map"
  | "class"
  | "skill"
  | "element"
  | "reaction"
  | "recipe"
  | "quest"
  | "lore"
  | "guide";

export interface WikiEntryRef {
  id: string;
  kind: WikiEntryKind;
  category: WikiNavCategoryId;
  title: string;
  subtitle?: string;
  keywords?: string[];
  /** Canonical hash route, e.g. `#item/wpn_starter` or `#elements`. */
  route: string;
  badge?: string;
  accentColor?: string;
  rarity?: string;
  tier?: number;
  biome?: string;
  isSpoiler?: boolean;
  spoilerReason?: string;
}

export interface WikiSpoilerMaskOptions {
  showSpoilers: boolean;
  revealedIds?: ReadonlySet<string>;
}

export interface WikiItemSourceRef {
  sourceKind: "enemy" | "boss" | "chest" | "mine" | "recipe" | "quest" | "gacha";
  sourceId: string;
  sourceName: string;
  mapId?: string;
  mapName?: string;
  chance?: number;
  guaranteed?: boolean;
  route?: string;
}

export interface WikiCatalogItem {
  id: string;
  name: string;
  category: string;
  rarity: string;
  tier?: number;
  slot?: string;
  requiredClass?: string;
  biomeTheme?: string;
  iconColor?: string;
  dropOnly?: boolean;
  isHidden?: boolean;
  hiddenSource?: string;
  hiddenHint?: string;
  sourceBossId?: string;
  seasonalBannerId?: string;
  gachaKeyBiome?: string;
  weaponSkillId?: string;
  setId?: string;
  passiveDesc?: string;
  desc?: string;
  lore?: string;
  sellPrice?: number;
  baseStats?: Record<string, number>;
  obtainedFrom?: WikiItemSourceRef[];
  isSpoiler?: boolean;
  spoilerReason?: string;
  [key: string]: unknown;
}

export interface WikiCatalogEnemyDrop {
  itemId: string;
  itemName?: string;
  rarity?: string;
  chance: number;
  guaranteed?: boolean;
  minQty?: number;
  maxQty?: number;
}

export interface WikiCatalogEnemy {
  id: string;
  name: string;
  biome: string;
  level: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  xp?: number;
  gold?: [number, number];
  ai?: string;
  isBoss?: boolean;
  isWorldBoss?: boolean;
  bleachShield?: number;
  elementAffinity?: string;
  elementWeakness?: string;
  drops?: WikiCatalogEnemyDrop[];
  mapIds?: string[];
  weaknessHint?: string;
  lore?: string;
  isSpoiler?: boolean;
  spoilerReason?: string;
  [key: string]: unknown;
}

export interface WikiCatalogMapDropEntry {
  sourceKind: string;
  sourceId: string;
  sourceName: string;
  itemId: string;
  itemName?: string;
  rarity?: string;
  chance: number;
  guaranteed?: boolean;
  minQty?: number;
  maxQty?: number;
  enhanceLevel?: number;
  exclusiveToMaps?: string[];
}

export interface WikiCatalogMap {
  id: string;
  name: string;
  subtitle?: string;
  biome?: string;
  minLevel: number;
  recommendedLevel: number;
  difficultyTier?: { rank: number; label: string; color: string };
  safeZone?: boolean;
  enemyLevelRange?: [number, number] | null;
  enemyIds?: string[];
  bossIds?: string[];
  mineIds?: string[];
  chestIds?: string[];
  waypointIds?: string[];
  portals?: { id: string; toMapId: string; minLevel: number; destinationWaypointId?: string }[];
  exclusiveItemIds?: string[];
  drops?: WikiCatalogMapDropEntry[];
  pityRules?: unknown[];
  isSpoiler?: boolean;
  spoilerReason?: string;
  [key: string]: unknown;
}

export interface WikiCatalogClass {
  id: string;
  name: string;
  vnName: string;
  role: string;
  weaponType: string;
  accent?: string;
  secondary?: string;
  baseStats?: Record<string, number>;
  skills?: Record<string, { name: string; desc: string }>;
  compatibleWeaponIds?: string[];
  compatibleSkillIds?: string[];
  [key: string]: unknown;
}

export interface WikiCatalogWeaponSkill {
  id: string;
  name: string;
  shortDesc?: string;
  detailDesc?: string;
  cooldown: number;
  element: string;
  accent?: string;
  staminaCost?: number;
  weaponIds?: string[];
  [key: string]: unknown;
}

export interface WikiCatalogElement {
  id: string;
  name: string;
  shortLabel?: string;
  color: string;
  accent?: string;
  role?: string;
  mechanic?: string;
  pigmentId?: string;
  infuseBonusDesc?: string;
  [key: string]: unknown;
}

export interface WikiCatalogReaction {
  key: string;
  elements: string[];
  group?: string;
  vnName: string;
  enName?: string;
  shortTag?: string;
  color?: string;
  atkMult?: number;
  radiusPx?: number;
  summary: string;
  [key: string]: unknown;
}

export interface WikiCatalogRecipe {
  id: string;
  resultDefId: string;
  resultName?: string;
  goldCost: number;
  materials: { defId: string; qty: number; name?: string }[];
  desc?: string;
  requiredLevel?: number;
  isHidden?: boolean;
  isHiddenRecipe?: boolean;
  unlockHint?: string;
  isSpoiler?: boolean;
  spoilerReason?: string;
  [key: string]: unknown;
}

export interface WikiCatalogQuest {
  id: string;
  title: string;
  chapter?: string;
  category?: string;
  recommendedLevel?: number;
  giverNpcId?: string;
  prereqQuestId?: string;
  isMain?: boolean;
  repeatable?: boolean;
  summary?: string;
  loreNote?: string;
  objectives?: { id?: string; kind?: string; targetId?: string; required?: number; label: string }[];
  rewards?: {
    gold?: number;
    xp?: number;
    items?: { defId: string; qty: number }[];
    classRewards?: string[];
  };
  isSpoiler?: boolean;
  spoilerReason?: string;
  [key: string]: unknown;
}

export interface WikiCatalogLoreTablet {
  id: string;
  chapter: string;
  title: string;
  biome: string;
  author?: string;
  accent?: string;
  excerpt?: string;
  body?: string[];
  rewardXp?: number;
  rewardGold?: number;
  rewardItem?: { defId: string; qty: number };
  isSpoiler?: boolean;
  spoilerReason?: string;
  [key: string]: unknown;
}

export interface WikiCatalogTrialShrine {
  id: string;
  title: string;
  biome: string;
  mode: string;
  durationSec?: number;
  target?: number;
  description?: string;
  rewardGold?: number;
  rewardXp?: number;
  isSpoiler?: boolean;
  spoilerReason?: string;
  [key: string]: unknown;
}

export interface WikiCatalogForgeSection {
  recipes: WikiCatalogRecipe[];
  enhanceRates?: { level: number; baseRate: number; goldCost?: number; materials?: { defId: string; qty: number }[] }[];
  pigments?: { element: string; label?: string; pigmentId: string; bonusHint?: string; color?: string }[];
  fateForge?: { sacrificeCount?: number; goldCost?: number; summary?: string };
  [key: string]: unknown;
}

export interface WikiCatalogLoreSection {
  prologue?: { worldName?: string; headline?: string; paragraphs?: string[] };
  tablets: WikiCatalogLoreTablet[];
  bossCodex?: { enemyId: string; chapter?: string; name: string; title?: string; biomeLabel?: string; lore?: string; weaknessHint?: string; isSpoiler?: boolean }[];
  trialShrines?: WikiCatalogTrialShrine[];
  [key: string]: unknown;
}

export interface WikiCatalogData {
  version?: number;
  generatedAt?: string;
  summary?: Record<string, number>;
  items?: WikiCatalogItem[] | Record<string, WikiCatalogItem>;
  enemies?: WikiCatalogEnemy[] | Record<string, WikiCatalogEnemy>;
  maps?: WikiCatalogMap[] | Record<string, WikiCatalogMap>;
  classes?: WikiCatalogClass[] | Record<string, WikiCatalogClass>;
  weaponSkills?: WikiCatalogWeaponSkill[] | Record<string, WikiCatalogWeaponSkill>;
  elements?: WikiCatalogElement[] | Record<string, WikiCatalogElement>;
  reactions?: WikiCatalogReaction[] | Record<string, WikiCatalogReaction>;
  recipes?: WikiCatalogRecipe[];
  forge?: WikiCatalogForgeSection;
  quests?: WikiCatalogQuest[];
  lore?: WikiCatalogLoreSection | WikiCatalogLoreTablet[];
  trialShrines?: WikiCatalogTrialShrine[];
  [key: string]: unknown;
}

export interface WikiGuideDoc {
  slug: string;
  title: string;
  summary: string;
  category?: string;
  order?: number;
  readingTimeMin?: number;
  tags?: string[];
  updatedAt?: string;
  markdown?: string;
  html?: string;
  isSpoiler?: boolean;
  spoilerReason?: string;
}

export interface WikiChangelogEntry {
  id?: string;
  version?: string;
  date: string;
  author?: string;
  title: string;
  branchOrCommit?: string;
  highlights?: string[];
  files?: string[];
}

export interface WikiRenderContext {
  route: WikiRoute;
  catalog: WikiCatalogData | null;
  catalogLoaded: boolean;
  catalogError: string | null;
  guides: WikiGuideDoc[];
  showSpoilers: boolean;
  revealedSpoilerIds: ReadonlySet<string>;
  apiBase: string;
  fetchImpl: typeof fetch;
  escapeHtml: (value: unknown) => string;
  navigate: (hashOrRoute: string) => void;
}

export type WikiCatalogSectionId =
  | "items"
  | "enemies"
  | "maps"
  | "classes"
  | "elements"
  | "forge"
  | "quests"
  | "lore";

export interface WikiCatalogRendererAdapter {
  renderSection?: (section: WikiCatalogSectionId, ctx: WikiRenderContext) => string | Promise<string>;
  renderItemDetail?: (itemId: string, ctx: WikiRenderContext) => string | Promise<string>;
  renderEnemyDetail?: (enemyId: string, ctx: WikiRenderContext) => string | Promise<string>;
  renderMapDetail?: (mapId: string, ctx: WikiRenderContext) => string | Promise<string>;
}

export interface WikiGuidesAdapter {
  guides?: WikiGuideDoc[];
  loadGuides?: () => Promise<WikiGuideDoc[]>;
  renderGuideList?: (ctx: WikiRenderContext) => string | Promise<string>;
  renderGuideDetail?: (
    slug: string,
    guide: WikiGuideDoc | undefined,
    ctx: WikiRenderContext
  ) => string | Promise<string>;
  renderGuideHtml?: (slug: string, guide?: WikiGuideDoc) => string;
}

export interface WikiLiveSectionAdapters {
  renderCodes?: (ctx: WikiRenderContext) => string | Promise<string>;
  renderEvents?: (ctx: WikiRenderContext) => string | Promise<string>;
  renderLeaderboard?: (ctx: WikiRenderContext) => string | Promise<string>;
  renderChangelog?: (ctx: WikiRenderContext) => string | Promise<string>;
}

export type WikiSeoHook = (route: WikiRoute, title: string, description: string) => void;

export interface WikiAppConfig {
  /** Pre-supplied catalog object (skips network fetch if provided). */
  catalog?: WikiCatalogData | null;
  /** Custom async loader for catalog JSON (defaults to fetching `../data/wiki-catalog.json`). */
  loadCatalog?: () => Promise<WikiCatalogData | null>;
  /** Relative URL to catalog JSON (defaults to `../data/wiki-catalog.json`). */
  catalogUrl?: string;
  /** Optional catalog page renderer (`renderCatalogPages` integration). */
  catalogRenderer?: WikiCatalogRendererAdapter;
  /** Optional guides list / renderer (`guidesData` integration). */
  guidesAdapter?: WikiGuidesAdapter;
  /** Pre-supplied static guides array. */
  guides?: WikiGuideDoc[];
  /** Optional live sections (`livePages` integration). */
  liveAdapters?: WikiLiveSectionAdapters;
  /** Relative URL to changelog JSON (defaults to `../data/wiki-changelog.json`). */
  changelogUrl?: string;
  /** Optional pre-supplied changelog entries. */
  changelogEntries?: WikiChangelogEntry[];
  /** API base URL for live endpoints (defaults safely to `API_BASE` or `""`). */
  apiBase?: string;
  /** Link to return back to main game (defaults to `../`). */
  gameUrl?: string;
  /** Custom `fetch` implementation (for tests / offline injection). */
  fetchImpl?: typeof fetch;
  /** Optional Storage backend (defaults to `window.localStorage` when available). */
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  /** Optional SEO hook invoked on route changes (`applyWikiSeoMeta`). */
  onRouteMeta?: WikiSeoHook;
  /** Custom document / window references for headless/mock-DOM tests. */
  doc?: Document;
  win?: Window;
  /** Whether to bind global hashchange/keydown listeners (defaults to `true`). */
  bindGlobalEvents?: boolean;
}

export interface WikiAppState {
  route: WikiRoute;
  showSpoilers: boolean;
  revealedSpoilerIds: Set<string>;
  mobileNavOpen: boolean;
  searchQuery: string;
  searchCategory: WikiNavCategoryId | "all";
  searchFocused: boolean;
  catalog: WikiCatalogData | null;
  catalogLoaded: boolean;
  catalogError: string | null;
  guides: WikiGuideDoc[];
  changelogEntries: WikiChangelogEntry[] | null;
}

export interface WikiAppController {
  getState: () => WikiAppState;
  navigate: (hashOrRoute: string) => Promise<void>;
  setShowSpoilers: (show: boolean) => Promise<void>;
  toggleSpoilers: () => Promise<void>;
  revealSpoilerEntry: (entryKey: string) => Promise<void>;
  setMobileNavOpen: (open: boolean) => void;
  setSearchQuery: (query: string, category?: WikiNavCategoryId | "all") => void;
  focusSearch: () => void;
  reloadData: () => Promise<void>;
  render: () => Promise<void>;
  destroy: () => void;
}
