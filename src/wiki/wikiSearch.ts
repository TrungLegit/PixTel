import { buildWikiHash, getWikiSidebarMeta } from "./wikiRouter";
import type {
  WikiCatalogClass,
  WikiCatalogData,
  WikiCatalogElement,
  WikiCatalogEnemy,
  WikiCatalogItem,
  WikiCatalogLoreSection,
  WikiCatalogLoreTablet,
  WikiCatalogMap,
  WikiCatalogQuest,
  WikiCatalogReaction,
  WikiCatalogRecipe,
  WikiCatalogTrialShrine,
  WikiCatalogWeaponSkill,
  WikiEntryRef,
  WikiGuideDoc,
  WikiNavCategoryId,
} from "./wikiTypes";

export const WIKI_SPOILER_STORAGE_KEY = "pixtel_wiki_show_spoilers";

export const SPOILER_BOSS_IDS = new Set<string>(["boss_the_eraser", "trial_eraser_echo"]);
export const SPOILER_LORE_IDS = new Set<string>(["lore_ruins_vaelor", "lore_ruins_sanctum", "trial_eraser_echo"]);
export const SPOILER_QUEST_IDS = new Set<string>(["q_final_eraser"]);

export interface WikiSearchOptions {
  category?: WikiNavCategoryId | "all";
  showSpoilers?: boolean;
  revealedIds?: ReadonlySet<string>;
  limit?: number;
  /** When true, omits masked spoiler items from results; default false masks their title & details instead. */
  hideMaskedSpoilers?: boolean;
}

export interface WikiSearchResult {
  entry: WikiEntryRef;
  masked: boolean;
  displayTitle: string;
  displaySubtitle: string;
  displayBadge: string;
  score: number;
}

export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_+\s-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function toCatalogArray<T>(input: T[] | Record<string, T> | undefined | null): T[] {
  if (!input) return [];
  if (Array.isArray(input)) return input;
  return Object.values(input);
}

export function isItemSpoiler(item: Pick<WikiCatalogItem, "id" | "isHidden" | "isSpoiler" | "sourceBossId">): boolean {
  if (item.isSpoiler || item.isHidden) return true;
  if (item.sourceBossId && SPOILER_BOSS_IDS.has(item.sourceBossId)) return true;
  return false;
}

export function isEnemySpoiler(
  enemy: Pick<WikiCatalogEnemy, "id" | "biome" | "isBoss" | "isWorldBoss" | "isSpoiler">
): boolean {
  if (enemy.isSpoiler || enemy.isWorldBoss) return true;
  if (SPOILER_BOSS_IDS.has(enemy.id)) return true;
  if (enemy.biome === "ruins" && enemy.isBoss) return true;
  return false;
}

export function isRecipeSpoiler(
  recipe: Pick<WikiCatalogRecipe, "id" | "isHidden" | "isHiddenRecipe" | "isSpoiler">
): boolean {
  return Boolean(recipe.isSpoiler || recipe.isHidden || recipe.isHiddenRecipe);
}

export function isQuestSpoiler(
  quest: Pick<WikiCatalogQuest, "id" | "chapter" | "recommendedLevel" | "isMain" | "isSpoiler">
): boolean {
  if (quest.isSpoiler || SPOILER_QUEST_IDS.has(quest.id)) return true;
  if (quest.chapter && quest.chapter.toUpperCase().includes("HỒI V")) return true;
  if (quest.isMain && (quest.recommendedLevel ?? 0) >= 18) return true;
  return false;
}

export function isLoreTabletSpoiler(
  tablet: Pick<WikiCatalogLoreTablet, "id" | "chapter" | "biome" | "isSpoiler">
): boolean {
  if (tablet.isSpoiler || SPOILER_LORE_IDS.has(tablet.id)) return true;
  if (tablet.chapter && tablet.chapter.toUpperCase().includes("HỒI V")) return true;
  if (tablet.biome === "ruins") return true;
  return false;
}

export function isTrialShrineSpoiler(
  shrine: Pick<WikiCatalogTrialShrine, "id" | "biome" | "isSpoiler">
): boolean {
  return Boolean(shrine.isSpoiler || SPOILER_BOSS_IDS.has(shrine.id) || shrine.biome === "ruins");
}

export function isSpoilerRevealed(
  entryKey: string,
  showSpoilers: boolean,
  revealedIds?: ReadonlySet<string>
): boolean {
  return showSpoilers || Boolean(revealedIds?.has(entryKey));
}

export function getSpoilerEntryKey(kind: string, id: string): string {
  return `${kind}:${id}`;
}

export function getMaskedSpoilerLabel(entry: Pick<WikiEntryRef, "category" | "spoilerReason">): string {
  const catLabel = getWikiSidebarMeta(entry.category).label;
  return `🔒 [Spoiler Ẩn · ${catLabel}]`;
}

export function getMaskedSpoilerSubtitle(entry: Pick<WikiEntryRef, "spoilerReason">): string {
  return entry.spoilerReason
    ? `Nội dung bị che (${entry.spoilerReason}). Bật 'Hiện Spoiler' hoặc mở thẻ để xem.`
    : "Đang bật Ẩn Spoiler — mở khóa để xem tên & thông số.";
}

/**
 * Builds a unified client-side search index from `WikiCatalogData` and `WikiGuideDoc[]`.
 * Handles partial/empty catalog states cleanly when optional modules aren't loaded yet.
 */
export function buildWikiSearchIndex(
  catalog: WikiCatalogData | null | undefined,
  guides: readonly WikiGuideDoc[] = []
): WikiEntryRef[] {
  const refs: WikiEntryRef[] = [];
  const seen = new Set<string>();
  const pushRef = (ref: WikiEntryRef) => {
    const key = `${ref.kind}:${ref.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    refs.push(ref);
  };

  if (catalog) {
    const items = toCatalogArray<WikiCatalogItem>(catalog.items);
    for (const item of items) {
      const spoiler = isItemSpoiler(item);
      pushRef({
        id: item.id,
        kind: "item",
        category: "items",
        title: item.name,
        subtitle: item.desc ?? `${item.category} · ${item.rarity}`,
        keywords: [
          item.id,
          item.category,
          item.rarity,
          item.slot ?? "",
          item.requiredClass ?? "",
          item.biomeTheme ?? "",
          item.weaponSkillId ?? "",
          item.dropOnly ? "doc la exotic" : "",
          spoiler ? "hidden secret an spoiler" : "",
        ].filter(Boolean),
        route: buildWikiHash("item", item.id),
        badge: spoiler ? "Ẩn" : item.dropOnly ? "Độc Lạ" : item.rarity.toUpperCase(),
        accentColor: item.iconColor,
        rarity: item.rarity,
        tier: item.tier,
        biome: item.biomeTheme,
        isSpoiler: spoiler,
        spoilerReason:
          item.spoilerReason ??
          (item.isHidden ? "Cổ vật ẩn / chế tạo hoặc Boss hậu kỳ" : undefined),
      });
    }

    const enemies = toCatalogArray<WikiCatalogEnemy>(catalog.enemies);
    for (const enemy of enemies) {
      const spoiler = isEnemySpoiler(enemy);
      pushRef({
        id: enemy.id,
        kind: "enemy",
        category: "enemies",
        title: enemy.name,
        subtitle: `LV.${enemy.level} · HP ${enemy.maxHp} · ${enemy.biome}`,
        keywords: [
          enemy.id,
          enemy.biome,
          enemy.isBoss ? "boss thu linh" : "quai",
          enemy.isWorldBoss ? "world boss cuoi" : "",
          enemy.elementAffinity ?? "",
          enemy.elementWeakness ?? "",
        ].filter(Boolean),
        route: buildWikiHash("enemy", enemy.id),
        badge: enemy.isWorldBoss ? "WORLD BOSS" : enemy.isBoss ? "BOSS" : `LV.${enemy.level}`,
        biome: enemy.biome,
        isSpoiler: spoiler,
        spoilerReason:
          enemy.spoilerReason ??
          (spoiler ? "Boss / nội dung Hồi V & Hậu kỳ" : undefined),
      });
    }

    const maps = toCatalogArray<WikiCatalogMap>(catalog.maps);
    for (const map of maps) {
      pushRef({
        id: map.id,
        kind: "map",
        category: "maps",
        title: map.name,
        subtitle: map.subtitle ?? `Cấp tối thiểu ${map.minLevel} · Khuyên dùng LV.${map.recommendedLevel}`,
        keywords: [
          map.id,
          map.biome ?? "",
          map.safeZone ? "safe zone thi tran" : "",
          ...(map.enemyIds ?? []),
          ...(map.bossIds ?? []),
          ...(map.exclusiveItemIds ?? []),
        ].filter(Boolean),
        route: buildWikiHash("map", map.id),
        badge: map.safeZone ? "AN TOÀN" : `LV.${map.minLevel}+`,
        accentColor: map.difficultyTier?.color,
        biome: map.biome ?? map.id,
        isSpoiler: Boolean(map.isSpoiler),
        spoilerReason: map.spoilerReason,
      });
    }

    const classes = toCatalogArray<WikiCatalogClass>(catalog.classes);
    for (const cls of classes) {
      pushRef({
        id: cls.id,
        kind: "class",
        category: "classes",
        title: `${cls.vnName} (${cls.name})`,
        subtitle: `${cls.role} · Vũ khí: ${cls.weaponType}`,
        keywords: [cls.id, cls.name, cls.vnName, cls.role, cls.weaponType],
        route: buildWikiHash("classes", undefined, { class: cls.id }),
        badge: "CLASS",
        accentColor: cls.accent,
      });
    }

    const skills = toCatalogArray<WikiCatalogWeaponSkill>(catalog.weaponSkills);
    for (const skill of skills) {
      pushRef({
        id: skill.id,
        kind: "skill",
        category: "classes",
        title: skill.name,
        subtitle: skill.shortDesc ?? `Kỹ năng [E] · Hệ ${skill.element} · CD ${skill.cooldown}s`,
        keywords: [skill.id, skill.element, ...(skill.weaponIds ?? [])],
        route: buildWikiHash("classes", undefined, { skill: skill.id }),
        badge: `SKILL [E] · ${skill.element.toUpperCase()}`,
        accentColor: skill.accent,
      });
    }

    const elements = toCatalogArray<WikiCatalogElement>(catalog.elements);
    for (const el of elements) {
      pushRef({
        id: el.id,
        kind: "element",
        category: "elements",
        title: `Nguyên tố ${el.name}`,
        subtitle: el.role ?? el.mechanic ?? "",
        keywords: [el.id, el.name, el.shortLabel ?? "", el.pigmentId ?? ""],
        route: buildWikiHash("elements", undefined, { element: el.id }),
        badge: el.shortLabel ?? el.id.toUpperCase(),
        accentColor: el.color,
      });
    }

    const reactions = toCatalogArray<WikiCatalogReaction>(catalog.reactions);
    for (const rx of reactions) {
      pushRef({
        id: rx.key,
        kind: "reaction",
        category: "elements",
        title: `${rx.vnName}${rx.enName ? ` (${rx.enName})` : ""}`,
        subtitle: rx.summary,
        keywords: [rx.key, rx.shortTag ?? "", ...rx.elements],
        route: buildWikiHash("elements", undefined, { reaction: rx.key }),
        badge: rx.elements.join(" + ").toUpperCase(),
        accentColor: rx.color,
      });
    }

    const recipes = catalog.forge?.recipes ?? catalog.recipes ?? [];
    for (const rec of recipes) {
      const spoiler = isRecipeSpoiler(rec);
      pushRef({
        id: rec.id,
        kind: "recipe",
        category: "forge",
        title: rec.resultName ? `Chế tạo: ${rec.resultName}` : `Công thức ${rec.resultDefId}`,
        subtitle: rec.desc ?? `Chi phí ${rec.goldCost}G`,
        keywords: [
          rec.id,
          rec.resultDefId,
          ...rec.materials.map((m) => m.defId),
          spoiler ? "hidden recipe bi mat" : "",
        ].filter(Boolean),
        route: buildWikiHash("forge", rec.id),
        badge: spoiler ? "Ẩn" : `${rec.goldCost}G`,
        isSpoiler: spoiler,
        spoilerReason: rec.spoilerReason ?? (spoiler ? "Công thức Lò Rèn bí mật" : undefined),
      });
    }

    const quests = toCatalogArray<WikiCatalogQuest>(catalog.quests);
    for (const quest of quests) {
      const spoiler = isQuestSpoiler(quest);
      pushRef({
        id: quest.id,
        kind: "quest",
        category: "quests",
        title: quest.title,
        subtitle: quest.summary ?? quest.chapter ?? "",
        keywords: [
          quest.id,
          quest.chapter ?? "",
          quest.category ?? "",
          quest.giverNpcId ?? "",
        ].filter(Boolean),
        route: buildWikiHash("quests", quest.id),
        badge: quest.repeatable ? "Lặp lại" : quest.isMain ? "Chính tuyến" : "Phụ tuyến",
        isSpoiler: spoiler,
        spoilerReason: quest.spoilerReason ?? (spoiler ? "Nhiệm vụ Hồi V / Hậu kỳ" : undefined),
      });
    }

    const loreField = catalog.lore;
    const loreTablets: WikiCatalogLoreTablet[] = Array.isArray(loreField)
      ? loreField
      : (loreField as WikiCatalogLoreSection | undefined)?.tablets ?? [];
    for (const tablet of loreTablets) {
      const spoiler = isLoreTabletSpoiler(tablet);
      pushRef({
        id: tablet.id,
        kind: "lore",
        category: "lore",
        title: tablet.title,
        subtitle: `${tablet.chapter} · ${tablet.excerpt ?? ""}`.trim(),
        keywords: [tablet.id, tablet.chapter, tablet.biome, tablet.author ?? ""].filter(Boolean),
        route: buildWikiHash("lore", tablet.id),
        badge: "Bia Ký",
        accentColor: tablet.accent,
        biome: tablet.biome,
        isSpoiler: spoiler,
        spoilerReason: tablet.spoilerReason ?? (spoiler ? "Bia Ký Hồi V — Cốt truyện cuối" : undefined),
      });
    }

    const trialShrines = [
      ...(!Array.isArray(loreField) ? loreField?.trialShrines ?? [] : []),
      ...(catalog.trialShrines ?? []),
    ];
    for (const shrine of trialShrines) {
      const spoiler = isTrialShrineSpoiler(shrine);
      pushRef({
        id: shrine.id,
        kind: "lore",
        category: "lore",
        title: shrine.title,
        subtitle: shrine.description ?? `${shrine.biome} · ${shrine.mode}`,
        keywords: [shrine.id, shrine.biome, shrine.mode],
        route: buildWikiHash("lore", shrine.id),
        badge: "Thử Thách",
        biome: shrine.biome,
        isSpoiler: spoiler,
        spoilerReason: shrine.spoilerReason ?? (spoiler ? "Thử thách hậu kỳ" : undefined),
      });
    }
  }

  for (const guide of guides) {
    pushRef({
      id: guide.slug,
      kind: "guide",
      category: "guides",
      title: guide.title,
      subtitle: guide.summary,
      keywords: [guide.slug, guide.category ?? "", ...(guide.tags ?? [])].filter(Boolean),
      route: buildWikiHash("guide", guide.slug),
      badge: "Hướng Dẫn",
      isSpoiler: Boolean(guide.isSpoiler),
      spoilerReason: guide.spoilerReason,
    });
  }

  return refs;
}

/**
 * Searches indexed Wiki entries with category filtering, Vietnamese diacritic folding,
 * and spoiler-aware masking when `showSpoilers === false`.
 */
export function searchWikiEntries(
  entries: readonly WikiEntryRef[],
  query: string,
  options: WikiSearchOptions = {}
): WikiSearchResult[] {
  const category = options.category ?? "all";
  const showSpoilers = Boolean(options.showSpoilers);
  const revealedIds = options.revealedIds;
  const limit = options.limit ?? 24;
  const hideMaskedSpoilers = Boolean(options.hideMaskedSpoilers);

  const normalizedQuery = normalizeSearchText(query);
  const tokens = normalizedQuery ? normalizedQuery.split(" ").filter(Boolean) : [];

  const matches: WikiSearchResult[] = [];

  for (const entry of entries) {
    if (category !== "all" && entry.category !== category) continue;

    const spoilerKey = getSpoilerEntryKey(entry.kind, entry.id);
    const revealed = !entry.isSpoiler || isSpoilerRevealed(spoilerKey, showSpoilers, revealedIds) || isSpoilerRevealed(entry.id, showSpoilers, revealedIds);
    const masked = Boolean(entry.isSpoiler && !revealed);

    if (masked && hideMaskedSpoilers) continue;

    const titleNorm = normalizeSearchText(entry.title);
    const idNorm = normalizeSearchText(entry.id);
    const subNorm = normalizeSearchText(entry.subtitle ?? "");
    const kwNorm = normalizeSearchText((entry.keywords ?? []).join(" "));
    const catNorm = normalizeSearchText(getWikiSidebarMeta(entry.category).label);

    let score = 0;
    if (tokens.length === 0) {
      score = entry.isSpoiler ? 1 : 5;
    } else {
      // When masked, still allow matching by category/id/title/keywords, OR score conservatively
      const haystack = `${titleNorm} ${idNorm} ${subNorm} ${kwNorm} ${catNorm}`;
      let allMatched = true;
      for (const tok of tokens) {
        if (!haystack.includes(tok)) {
          allMatched = false;
          break;
        }
        if (idNorm === tok || titleNorm === tok) score += 100;
        else if (titleNorm.startsWith(tok) || idNorm.startsWith(tok)) score += 60;
        else if (titleNorm.includes(tok)) score += 35;
        else if (idNorm.includes(tok)) score += 25;
        else if (kwNorm.includes(tok)) score += 15;
        else score += 8;
      }
      if (!allMatched) continue;
    }

    matches.push({
      entry,
      masked,
      displayTitle: masked ? getMaskedSpoilerLabel(entry) : entry.title,
      displaySubtitle: masked ? getMaskedSpoilerSubtitle(entry) : entry.subtitle ?? "",
      displayBadge: masked ? "SPOILER" : entry.badge ?? getWikiSidebarMeta(entry.category).shortLabel ?? "",
      score,
    });
  }

  matches.sort((a, b) => {
    if (a.masked !== b.masked) return a.masked ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    return a.displayTitle.localeCompare(b.displayTitle, "vi");
  });

  return matches.slice(0, Math.max(1, limit));
}
