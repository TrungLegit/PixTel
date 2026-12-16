import { getApiBase } from "../config/api";
import { buildWikiHash, getWikiSidebarMeta, parseWikiHash, WIKI_SIDEBAR_ITEMS } from "./wikiRouter";
import {
  buildWikiSearchIndex,
  getSpoilerEntryKey,
  isEnemySpoiler,
  isItemSpoiler,
  isLoreTabletSpoiler,
  isQuestSpoiler,
  isRecipeSpoiler,
  isSpoilerRevealed,
  isTrialShrineSpoiler,
  searchWikiEntries,
  toCatalogArray,
  WIKI_SPOILER_STORAGE_KEY,
} from "./wikiSearch";
import { ensureWikiStyles } from "./wikiStyles";
import { createCatalogRendererAdapter } from "./renderCatalogPages";
import { WIKI_GUIDES, renderGuideHtml, renderGuidesIndexHtml } from "./guidesData";
import {
  filterChangelogEntries,
  loadChangelogPage,
  loadLiveWikiPage,
  renderChangelogEntriesListHtml,
  renderChangelogHtml,
  type LivePageContext,
  type WikiChangelogPayload as LiveWikiChangelogPayload,
} from "./livePages";
import { applyWikiSeoMeta } from "./wikiLinks";
import { applyUiFontScale, loadUiFontScale, type UiFontScalePreset } from "../utils/typography";
import type {
  WikiAppConfig,
  WikiAppController,
  WikiAppState,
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
  WikiCatalogSectionId,
  WikiCatalogTrialShrine,
  WikiCatalogWeaponSkill,
  WikiChangelogEntry,
  WikiEntryRef,
  WikiGuideDoc,
  WikiNavCategoryId,
  WikiRenderContext,
  WikiRoute,
} from "./wikiTypes";

const SIDEBAR_GROUPS: ReadonlyArray<{ id: "overview" | "encyclopedia" | "guides" | "live"; label: string }> = [
  { id: "overview", label: "Tổng Quan" },
  { id: "encyclopedia", label: "Bách Khoa Aethel-16" },
  { id: "guides", label: "Cẩm Nang" },
  { id: "live", label: "Trực Tuyến & Tin Tức" },
];

const SEARCH_FILTER_OPTIONS: ReadonlyArray<{ id: WikiNavCategoryId | "all"; label: string }> = [
  { id: "all", label: "Tất cả mục" },
  { id: "items", label: "Vật Phẩm" },
  { id: "enemies", label: "Quái & Boss" },
  { id: "maps", label: "Bản Đồ & Drop" },
  { id: "classes", label: "Class & Kỹ Năng" },
  { id: "elements", label: "Nguyên Tố & Phản Ứng" },
  { id: "forge", label: "Lò Rèn" },
  { id: "quests", label: "Nhiệm Vụ" },
  { id: "lore", label: "Bia Ký (Lore)" },
  { id: "guides", label: "Hướng Dẫn" },
];

export function escapeWikiHtml(value: unknown): string {
  const str = String(value ?? "");
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getSafeStorage(config: WikiAppConfig, win: Window | undefined): Pick<Storage, "getItem" | "setItem"> | null {
  if (config.storage !== undefined) return config.storage;
  try {
    return win?.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadSpoilerPreference(storage?: Pick<Storage, "getItem"> | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(WIKI_SPOILER_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveSpoilerPreference(
  showSpoilers: boolean,
  storage?: Pick<Storage, "setItem"> | null
): void {
  if (!storage) return;
  try {
    storage.setItem(WIKI_SPOILER_STORAGE_KEY, showSpoilers ? "true" : "false");
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

function isCatalogSection(section: string): section is WikiCatalogSectionId {
  return (
    section === "items" ||
    section === "enemies" ||
    section === "maps" ||
    section === "classes" ||
    section === "elements" ||
    section === "forge" ||
    section === "quests" ||
    section === "lore"
  );
}

function renderSpoilerBox(
  spoilerKey: string,
  title: string,
  reason: string,
  escapeHtml: (v: unknown) => string
): string {
  return `
    <article class="wiki-card wiki-spoiler-card is-masked" data-spoiler-key="${escapeHtml(spoilerKey)}">
      <div class="wiki-card-head">
        <h3 class="wiki-card-title">🔒 Nội Dung Spoiler Đang Ẩn</h3>
        <span class="wiki-badge">SPOILER</span>
      </div>
      <div class="wiki-spoiler-veil">
        <div><strong>Lý do che:</strong> ${escapeHtml(reason)}</div>
        <div>Bật <em>Hiện Spoiler</em> ở thanh trên hoặc nhấn nút bên dưới để mở riêng mục <code>${escapeHtml(title)}</code>.</div>
        <button type="button" class="wiki-reveal-btn" data-reveal-spoiler="${escapeHtml(spoilerKey)}">👁 Hiện Spoiler</button>
      </div>
    </article>
  `;
}

function renderStatsChips(stats: Record<string, number> | undefined, escapeHtml: (v: unknown) => string): string {
  if (!stats) return "";
  const pairs = Object.entries(stats).filter(([, val]) => typeof val === "number" && val !== 0);
  if (pairs.length === 0) return "";
  return pairs
    .map(([k, v]) => `<span class="wiki-badge">${escapeHtml(k)}: ${v > 0 ? `+${v}` : v}</span>`)
    .join(" ");
}

function countCatalogMetrics(catalog: WikiCatalogData | null, guides: readonly WikiGuideDoc[]) {
  if (!catalog) {
    return {
      items: 0,
      enemies: 0,
      maps: 0,
      skills: 0,
      reactions: 0,
      recipes: 0,
      quests: 0,
      guides: guides.length,
    };
  }
  const recipes = catalog.forge?.recipes ?? catalog.recipes ?? [];
  return {
    items: toCatalogArray(catalog.items).length,
    enemies: toCatalogArray(catalog.enemies).length,
    maps: toCatalogArray(catalog.maps).length,
    skills: toCatalogArray(catalog.weaponSkills).length,
    reactions: toCatalogArray(catalog.reactions).length,
    recipes: recipes.length,
    quests: toCatalogArray(catalog.quests).length,
    guides: guides.length,
  };
}

function renderFallbackHome(ctx: WikiRenderContext): string {
  const { catalog, catalogLoaded, catalogError, guides, showSpoilers, escapeHtml } = ctx;
  const stats = countCatalogMetrics(catalog, guides);

  const statusNotice = !catalogLoaded
    ? `<div class="wiki-notice">⏳ Đang tải dữ liệu bách khoa PIXTEL...</div>`
    : catalog
      ? `<div class="wiki-notice">✅ Dữ liệu Wiki đã sẵn sàng (${stats.items} vật phẩm · ${stats.enemies} quái/boss · ${stats.maps} bản đồ · ${stats.reactions} phản ứng).</div>`
      : `<div class="wiki-notice is-warn">⚠ Chưa nạp được <code>wiki-catalog.json</code>${catalogError ? ` (${escapeHtml(catalogError)})` : ""}. Thanh tìm kiếm, điều hướng hash, bộ lọc Spoiler và các mục Hướng Dẫn/Trực Tuyến vẫn hoạt động đầy đủ.</div>`;

  const cardsHtml = WIKI_SIDEBAR_ITEMS.filter((it) => it.id !== "home")
    .map(
      (item) => `
      <article class="wiki-card">
        <div class="wiki-card-head">
          <h3 class="wiki-card-title">${escapeHtml(item.icon)} ${escapeHtml(item.label)}</h3>
          <span class="wiki-badge">${escapeHtml(item.hash)}</span>
        </div>
        <p class="wiki-card-desc">${escapeHtml(item.description ?? "")}</p>
        <div>
          <a class="wiki-px-btn is-cyan" href="${escapeHtml(item.hash)}" data-wiki-route="${escapeHtml(item.hash)}">Mở mục →</a>
        </div>
      </article>
    `
    )
    .join("");

  return `
    <section class="wiki-hero">
      <div class="wiki-hero-eyebrow">BIÊN NIÊN SỬ AETHEL-16 · BÁCH KHOA 16-BIT</div>
      <h1 class="wiki-hero-title">PIXTEL WIKI — TRA CỨU TOÀN DIỆN</h1>
      <p class="wiki-hero-sub">
        Tra cứu trang bị 5 Tier, Độc Lạ, 5 Class &amp; 54 Kỹ Năng Vũ Khí [E], 27 Quái &amp; Boss trên 10 bản đồ, 9 Nguyên Tố &amp; 28+1 Phản Ứng,
        Lò Rèn Lăng Kính, Bia Ký và cẩm nang thực chiến. Nhấn <strong>/</strong> hoặc <strong>Ctrl+K</strong> để tìm nhanh bất cứ đâu.
      </p>
    </section>
    ${statusNotice}
    <div class="wiki-spoiler-banner">
      <span>
        🛡 Chế độ <strong>Ẩn Spoiler</strong> hiện đang <strong>${showSpoilers ? "TẮT (Hiển thị toàn bộ nội dung ẩn & Hồi V)" : "BẬT (Che cổ vật ẩn, công thức bí mật & Boss/Lore Hồi V)"}</strong>.
      </span>
      <button type="button" class="wiki-reveal-btn" data-toggle-spoilers="1">
        ${showSpoilers ? "🛡 Bật lại Ẩn Spoiler" : "👁 Hiện toàn bộ Spoiler"}
      </button>
    </div>
    <div class="wiki-stats-row">
      <div class="wiki-stat-box"><div class="wiki-stat-val">${stats.items}</div><div class="wiki-stat-lbl">Vật phẩm</div></div>
      <div class="wiki-stat-box"><div class="wiki-stat-val">${stats.enemies}</div><div class="wiki-stat-lbl">Quái &amp; Boss</div></div>
      <div class="wiki-stat-box"><div class="wiki-stat-val">${stats.maps}</div><div class="wiki-stat-lbl">Bản đồ</div></div>
      <div class="wiki-stat-box"><div class="wiki-stat-val">${stats.reactions}</div><div class="wiki-stat-lbl">Phản ứng</div></div>
      <div class="wiki-stat-box"><div class="wiki-stat-val">${stats.recipes}</div><div class="wiki-stat-lbl">Công thức Lò Rèn</div></div>
      <div class="wiki-stat-box"><div class="wiki-stat-val">${stats.guides}</div><div class="wiki-stat-lbl">Cẩm nang hướng dẫn</div></div>
    </div>
    <section class="wiki-grid">${cardsHtml}</section>
  `;
}

function renderFallbackCatalogSection(section: WikiCatalogSectionId, ctx: WikiRenderContext): string {
  const { catalog, catalogLoaded, catalogError, showSpoilers, revealedSpoilerIds, escapeHtml } = ctx;
  const meta = getWikiSidebarMeta(section);

  if (!catalogLoaded) {
    return `<div class="wiki-panel"><h2>${escapeHtml(meta.icon)} ${escapeHtml(meta.label)}</h2><p>⏳ Đang nạp dữ liệu từ catalog...</p></div>`;
  }
  if (!catalog) {
    return `
      <div class="wiki-panel">
        <h2>${escapeHtml(meta.icon)} ${escapeHtml(meta.label)}</h2>
        <div class="wiki-notice is-warn">
          Dữ liệu tự động cho mục <strong>${escapeHtml(meta.label)}</strong> chưa sẵn sàng${catalogError ? ` (${escapeHtml(catalogError)})` : ""}.
          Khi tích hợp <code>wiki-catalog.json</code> và <code>renderCatalogPages.ts</code>, toàn bộ dữ liệu sẽ hiển thị tại đây.
        </div>
      </div>
    `;
  }

  switch (section) {
    case "items": {
      const items = toCatalogArray<WikiCatalogItem>(catalog.items);
      if (items.length === 0) return `<div class="wiki-panel">Chưa có vật phẩm trong catalog.</div>`;
      const cards = items
        .map((item) => {
          const spoiler = isItemSpoiler(item);
          const key = getSpoilerEntryKey("item", item.id);
          if (spoiler && !isSpoilerRevealed(key, showSpoilers, revealedSpoilerIds) && !revealedSpoilerIds.has(item.id)) {
            return renderSpoilerBox(
              key,
              item.id,
              item.spoilerReason ?? "Vật phẩm ẩn / hậu kỳ (isHidden)",
              escapeHtml
            );
          }
          const href = buildWikiHash("item", item.id);
          return `
            <article class="wiki-card">
              <div class="wiki-card-head">
                <h3 class="wiki-card-title"><a href="${escapeHtml(href)}" data-wiki-route="${escapeHtml(href)}">${escapeHtml(item.name)}</a></h3>
                <span class="wiki-badge rarity-${escapeHtml(item.rarity)}">${escapeHtml(item.rarity)}</span>
              </div>
              <p class="wiki-card-desc">${escapeHtml(item.desc ?? "")}</p>
              <div>${renderStatsChips(item.baseStats, escapeHtml)}</div>
            </article>
          `;
        })
        .join("");
      return `<div class="wiki-panel"><h2>⚔ Vật Phẩm (${items.length})</h2></div><section class="wiki-grid">${cards}</section>`;
    }

    case "enemies": {
      const enemies = toCatalogArray<WikiCatalogEnemy>(catalog.enemies);
      if (enemies.length === 0) return `<div class="wiki-panel">Chưa có quái/Boss trong catalog.</div>`;
      const cards = enemies
        .map((enemy) => {
          const spoiler = isEnemySpoiler(enemy);
          const key = getSpoilerEntryKey("enemy", enemy.id);
          if (spoiler && !isSpoilerRevealed(key, showSpoilers, revealedSpoilerIds) && !revealedSpoilerIds.has(enemy.id)) {
            return renderSpoilerBox(
              key,
              enemy.id,
              enemy.spoilerReason ?? "Boss Hồi V / hậu kỳ",
              escapeHtml
            );
          }
          const href = buildWikiHash("enemy", enemy.id);
          return `
            <article class="wiki-card">
              <div class="wiki-card-head">
                <h3 class="wiki-card-title"><a href="${escapeHtml(href)}" data-wiki-route="${escapeHtml(href)}">${escapeHtml(enemy.name)}</a></h3>
                <span class="wiki-badge">${enemy.isWorldBoss ? "WORLD BOSS" : enemy.isBoss ? "BOSS" : `LV.${enemy.level}`}</span>
              </div>
              <p class="wiki-card-desc">Quần xã: ${escapeHtml(enemy.biome)} · HP ${enemy.maxHp} · ATK ${enemy.atk} · DEF ${enemy.def}</p>
            </article>
          `;
        })
        .join("");
      return `<div class="wiki-panel"><h2>👾 Quái &amp; Boss (${enemies.length})</h2></div><section class="wiki-grid">${cards}</section>`;
    }

    case "maps": {
      const maps = toCatalogArray<WikiCatalogMap>(catalog.maps);
      if (maps.length === 0) return `<div class="wiki-panel">Chưa có bản đồ trong catalog.</div>`;
      const cards = maps
        .map((m) => {
          const href = buildWikiHash("map", m.id);
          return `
            <article class="wiki-card">
              <div class="wiki-card-head">
                <h3 class="wiki-card-title"><a href="${escapeHtml(href)}" data-wiki-route="${escapeHtml(href)}">${escapeHtml(m.name)}</a></h3>
                <span class="wiki-badge">${m.safeZone ? "An Toàn" : `LV.${m.minLevel}+`}</span>
              </div>
              <p class="wiki-card-desc">${escapeHtml(m.subtitle ?? "")}</p>
            </article>
          `;
        })
        .join("");
      return `<div class="wiki-panel"><h2>🗺 Bản Đồ &amp; Drop (${maps.length})</h2></div><section class="wiki-grid">${cards}</section>`;
    }

    case "classes": {
      const classes = toCatalogArray<WikiCatalogClass>(catalog.classes);
      const skills = toCatalogArray<WikiCatalogWeaponSkill>(catalog.weaponSkills);
      const classCards = classes
        .map(
          (c) => `
          <article class="wiki-card">
            <div class="wiki-card-head">
              <h3 class="wiki-card-title">${escapeHtml(c.vnName)}</h3>
              <span class="wiki-badge">${escapeHtml(c.name)}</span>
            </div>
            <p class="wiki-card-desc">${escapeHtml(c.role)} · ${escapeHtml(c.weaponType)}</p>
          </article>
        `
        )
        .join("");
      const skillRows = skills
        .map(
          (s) => `
          <tr>
            <td><code>${escapeHtml(s.id)}</code></td>
            <td><strong>${escapeHtml(s.name)}</strong></td>
            <td>${escapeHtml(s.element)}</td>
            <td>${s.cooldown}s</td>
            <td>${escapeHtml(s.shortDesc ?? s.detailDesc ?? "")}</td>
          </tr>
        `
        )
        .join("");
      return `
        <div class="wiki-panel"><h2>🛡 Class (${classes.length}) &amp; Kỹ Năng Vũ Khí (${skills.length})</h2></div>
        <section class="wiki-grid">${classCards}</section>
        ${
          skills.length > 0
            ? `<div class="wiki-table-wrap"><table class="wiki-table"><thead><tr><th>ID</th><th>Tên Kỹ Năng [E]</th><th>Hệ</th><th>CD</th><th>Mô Tả</th></tr></thead><tbody>${skillRows}</tbody></table></div>`
            : ""
        }
      `;
    }

    case "elements": {
      const elements = toCatalogArray<WikiCatalogElement>(catalog.elements);
      const reactions = toCatalogArray<WikiCatalogReaction>(catalog.reactions);
      const elCards = elements
        .map(
          (e) => `
          <article class="wiki-card">
            <div class="wiki-card-head">
              <h3 class="wiki-card-title">${escapeHtml(e.name)}</h3>
              <span class="wiki-badge">${escapeHtml(e.shortLabel ?? e.id)}</span>
            </div>
            <p class="wiki-card-desc">${escapeHtml(e.role ?? e.mechanic ?? "")}</p>
          </article>
        `
        )
        .join("");
      const rxRows = reactions
        .map(
          (r) => `
          <tr>
            <td><strong>${escapeHtml(r.vnName)}</strong></td>
            <td><code>${escapeHtml(r.elements.join(" + "))}</code></td>
            <td>${r.atkMult ? `${r.atkMult}×` : "—"}</td>
            <td>${escapeHtml(r.summary)}</td>
          </tr>
        `
        )
        .join("");
      return `
        <div class="wiki-panel"><h2>✦ Nguyên Tố (${elements.length}) &amp; Phản Ứng (${reactions.length})</h2></div>
        <section class="wiki-grid">${elCards}</section>
        ${
          reactions.length > 0
            ? `<div class="wiki-table-wrap"><table class="wiki-table"><thead><tr><th>Phản Ứng</th><th>Cặp Hệ</th><th>Sát Thương</th><th>Hiệu Ứng</th></tr></thead><tbody>${rxRows}</tbody></table></div>`
            : ""
        }
      `;
    }

    case "forge": {
      const recipes = catalog.forge?.recipes ?? catalog.recipes ?? [];
      const rows = recipes
        .map((r: WikiCatalogRecipe) => {
          const spoiler = isRecipeSpoiler(r);
          const key = getSpoilerEntryKey("recipe", r.id);
          if (spoiler && !isSpoilerRevealed(key, showSpoilers, revealedSpoilerIds) && !revealedSpoilerIds.has(r.id)) {
            return renderSpoilerBox(
              key,
              r.id,
              r.spoilerReason ?? "Công thức bí truyền Lò Rèn Lăng Kính",
              escapeHtml
            );
          }
          return `
            <article class="wiki-card">
              <div class="wiki-card-head">
                <h3 class="wiki-card-title">${escapeHtml(r.resultName ?? r.resultDefId)}</h3>
                <span class="wiki-badge">${r.goldCost}G</span>
              </div>
              <p class="wiki-card-desc">${escapeHtml(r.desc ?? "")}</p>
            </article>
          `;
        })
        .join("");
      return `<div class="wiki-panel"><h2>⚒ Ma Trận Lò Rèn (${recipes.length} công thức)</h2></div><section class="wiki-grid">${rows}</section>`;
    }

    case "quests": {
      const quests = toCatalogArray<WikiCatalogQuest>(catalog.quests);
      const cards = quests
        .map((q) => {
          const spoiler = isQuestSpoiler(q);
          const key = getSpoilerEntryKey("quest", q.id);
          if (spoiler && !isSpoilerRevealed(key, showSpoilers, revealedSpoilerIds) && !revealedSpoilerIds.has(q.id)) {
            return renderSpoilerBox(key, q.id, q.spoilerReason ?? "Nhiệm vụ Hồi V", escapeHtml);
          }
          return `
            <article class="wiki-card">
              <div class="wiki-card-head">
                <h3 class="wiki-card-title">${escapeHtml(q.title)}</h3>
                <span class="wiki-badge">${escapeHtml(q.chapter ?? q.category ?? "Quest")}</span>
              </div>
              <p class="wiki-card-desc">${escapeHtml(q.summary ?? "")}</p>
            </article>
          `;
        })
        .join("");
      return `<div class="wiki-panel"><h2>📜 Nhiệm Vụ (${quests.length})</h2></div><section class="wiki-grid">${cards}</section>`;
    }

    case "lore": {
      const loreField = catalog.lore;
      const tablets: WikiCatalogLoreTablet[] = Array.isArray(loreField)
        ? loreField
        : (loreField as WikiCatalogLoreSection | undefined)?.tablets ?? [];
      const shrines: WikiCatalogTrialShrine[] = [
        ...(!Array.isArray(loreField) ? loreField?.trialShrines ?? [] : []),
        ...(catalog.trialShrines ?? []),
      ];
      const tabletCards = tablets
        .map((t) => {
          const spoiler = isLoreTabletSpoiler(t);
          const key = getSpoilerEntryKey("lore", t.id);
          if (spoiler && !isSpoilerRevealed(key, showSpoilers, revealedSpoilerIds) && !revealedSpoilerIds.has(t.id)) {
            return renderSpoilerBox(key, t.id, t.spoilerReason ?? "Bia Ký Hồi V", escapeHtml);
          }
          return `
            <article class="wiki-card">
              <div class="wiki-card-head">
                <h3 class="wiki-card-title">${escapeHtml(t.title)}</h3>
                <span class="wiki-badge">${escapeHtml(t.chapter)}</span>
              </div>
              <p class="wiki-card-desc">${escapeHtml(t.excerpt ?? "")}</p>
            </article>
          `;
        })
        .join("");
      const shrineCards = shrines
        .map((s) => {
          const spoiler = isTrialShrineSpoiler(s);
          const key = getSpoilerEntryKey("lore", s.id);
          if (spoiler && !isSpoilerRevealed(key, showSpoilers, revealedSpoilerIds) && !revealedSpoilerIds.has(s.id)) {
            return renderSpoilerBox(key, s.id, s.spoilerReason ?? "Bệ Thử Thách hậu kỳ", escapeHtml);
          }
          return `
            <article class="wiki-card">
              <div class="wiki-card-head">
                <h3 class="wiki-card-title">${escapeHtml(s.title)}</h3>
                <span class="wiki-badge">${escapeHtml(s.mode)}</span>
              </div>
              <p class="wiki-card-desc">${escapeHtml(s.description ?? "")}</p>
            </article>
          `;
        })
        .join("");
      return `
        <div class="wiki-panel"><h2>🗿 Bia Ký (${tablets.length}) &amp; Bệ Thử Thách (${shrines.length})</h2></div>
        <section class="wiki-grid">${tabletCards}${shrineCards}</section>
      `;
    }
  }
}

function renderFallbackDetail(
  kind: "item" | "enemy" | "map",
  id: string,
  ctx: WikiRenderContext
): string {
  const { catalog, catalogLoaded, showSpoilers, revealedSpoilerIds, escapeHtml } = ctx;
  if (!catalogLoaded) return `<div class="wiki-panel">⏳ Đang nạp chi tiết <code>${escapeHtml(id)}</code>...</div>`;
  if (!catalog) {
    return `<div class="wiki-panel"><h2>${escapeHtml(id)}</h2><div class="wiki-notice is-warn">Chưa có dữ liệu catalog để hiển thị chi tiết mục này.</div></div>`;
  }

  if (kind === "item") {
    const item = toCatalogArray<WikiCatalogItem>(catalog.items).find((x) => x.id === id);
    if (!item) return `<div class="wiki-panel">Không tìm thấy vật phẩm <code>${escapeHtml(id)}</code>.</div>`;
    const key = getSpoilerEntryKey("item", item.id);
    if (isItemSpoiler(item) && !isSpoilerRevealed(key, showSpoilers, revealedSpoilerIds) && !revealedSpoilerIds.has(item.id)) {
      return renderSpoilerBox(key, item.id, item.spoilerReason ?? "Vật phẩm ẩn / hậu kỳ", escapeHtml);
    }
    return `
      <div class="wiki-panel">
        <div class="wiki-card-head">
          <h2>${escapeHtml(item.name)}</h2>
          <span class="wiki-badge rarity-${escapeHtml(item.rarity)}">${escapeHtml(item.rarity)}</span>
        </div>
        <p>${escapeHtml(item.desc ?? "")}</p>
        ${item.hiddenHint ? `<p><strong>Gợi ý mở khóa:</strong> ${escapeHtml(item.hiddenHint)}</p>` : ""}
        <div>${renderStatsChips(item.baseStats, escapeHtml)}</div>
        <div style="margin-top:12px"><a class="wiki-px-btn" href="#items" data-wiki-route="#items">← Danh sách Vật Phẩm</a></div>
      </div>
    `;
  }

  if (kind === "enemy") {
    const enemy = toCatalogArray<WikiCatalogEnemy>(catalog.enemies).find((x) => x.id === id);
    if (!enemy) return `<div class="wiki-panel">Không tìm thấy quái/Boss <code>${escapeHtml(id)}</code>.</div>`;
    const key = getSpoilerEntryKey("enemy", enemy.id);
    if (isEnemySpoiler(enemy) && !isSpoilerRevealed(key, showSpoilers, revealedSpoilerIds) && !revealedSpoilerIds.has(enemy.id)) {
      return renderSpoilerBox(key, enemy.id, enemy.spoilerReason ?? "Boss Hồi V / hậu kỳ", escapeHtml);
    }
    return `
      <div class="wiki-panel">
        <div class="wiki-card-head">
          <h2>${escapeHtml(enemy.name)}</h2>
          <span class="wiki-badge">LV.${enemy.level}</span>
        </div>
        <p>Quần xã: <strong>${escapeHtml(enemy.biome)}</strong> · HP ${enemy.maxHp} · ATK ${enemy.atk} · DEF ${enemy.def}</p>
        ${enemy.weaknessHint ? `<p><strong>Khắc chế:</strong> ${escapeHtml(enemy.weaknessHint)}</p>` : ""}
        <div style="margin-top:12px"><a class="wiki-px-btn" href="#enemies" data-wiki-route="#enemies">← Danh sách Quái &amp; Boss</a></div>
      </div>
    `;
  }

  const map = toCatalogArray<WikiCatalogMap>(catalog.maps).find((x) => x.id === id);
  if (!map) return `<div class="wiki-panel">Không tìm thấy bản đồ <code>${escapeHtml(id)}</code>.</div>`;
  return `
    <div class="wiki-panel">
      <div class="wiki-card-head">
        <h2>${escapeHtml(map.name)}</h2>
        <span class="wiki-badge">${map.safeZone ? "An Toàn" : `LV.${map.minLevel}+`}</span>
      </div>
      <p>${escapeHtml(map.subtitle ?? "")}</p>
      <div style="margin-top:12px"><a class="wiki-px-btn" href="#maps" data-wiki-route="#maps">← Danh sách Bản Đồ</a></div>
    </div>
  `;
}

function renderFallbackGuides(
  slug: string | undefined,
  ctx: WikiRenderContext
): string {
  const { guides, escapeHtml } = ctx;
  if (slug) {
    const guide = guides.find((g) => g.slug === slug);
    if (!guide) {
      return `
        <div class="wiki-panel">
          <h2>📖 Không tìm thấy hướng dẫn</h2>
          <p>Không tìm thấy bài viết <code>${escapeHtml(slug)}</code>.</p>
          <a class="wiki-px-btn" href="#guides" data-wiki-route="#guides">← Danh sách Hướng Dẫn</a>
        </div>
      `;
    }
    return `
      <article class="wiki-panel wiki-prose">
        <h1>${escapeHtml(guide.title)}</h1>
        <p><em>${escapeHtml(guide.summary)}</em></p>
        ${guide.html ?? `<pre>${escapeWikiHtml(guide.markdown ?? "")}</pre>`}
        <div style="margin-top:14px"><a class="wiki-px-btn" href="#guides" data-wiki-route="#guides">← Quay lại Hướng Dẫn</a></div>
      </article>
    `;
  }

  if (guides.length === 0) {
    return `
      <div class="wiki-panel">
        <h2>📖 Hướng Dẫn Người Chơi</h2>
        <div class="wiki-notice">
          Module <code>guidesData</code> chưa được gắn hoặc đang trống. Sẽ tự động hiển thị 6 cẩm nang Markdown tiếng Việt khi tích hợp.
        </div>
      </div>
    `;
  }

  const cards = guides
    .map((g) => {
      const href = buildWikiHash("guide", g.slug);
      return `
        <article class="wiki-card">
          <div class="wiki-card-head">
            <h3 class="wiki-card-title"><a href="${escapeHtml(href)}" data-wiki-route="${escapeHtml(href)}">${escapeHtml(g.title)}</a></h3>
            <span class="wiki-badge">${escapeHtml(g.category ?? "Cẩm Nang")}</span>
          </div>
          <p class="wiki-card-desc">${escapeHtml(g.summary)}</p>
        </article>
      `;
    })
    .join("");
  return `<div class="wiki-panel"><h2>📖 Hướng Dẫn Người Chơi (${guides.length})</h2></div><section class="wiki-grid">${cards}</section>`;
}

function renderFallbackLiveSection(
  section: "codes" | "events" | "leaderboard" | "changelog",
  ctx: WikiRenderContext,
  changelogEntries: WikiChangelogEntry[] | null
): string {
  const { apiBase, escapeHtml } = ctx;
  const meta = getWikiSidebarMeta(section);

  if (section === "changelog" && changelogEntries && changelogEntries.length > 0) {
    const items = changelogEntries
      .map(
        (entry) => `
        <article class="wiki-card">
          <div class="wiki-card-head">
            <h3 class="wiki-card-title">${escapeHtml(entry.title)}</h3>
            <span class="wiki-badge">${escapeHtml(entry.version ?? entry.date)}</span>
          </div>
          <p class="wiki-card-desc">${escapeHtml(entry.date)}${entry.author ? ` · ${escapeHtml(entry.author)}` : ""}</p>
          ${
            entry.highlights && entry.highlights.length > 0
              ? `<ul>${entry.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join("")}</ul>`
              : ""
          }
        </article>
      `
      )
      .join("");
    return `<div class="wiki-panel"><h2>📝 Nhật Ký Cập Nhật</h2></div><section class="wiki-grid">${items}</section>`;
  }

  const offlineHint = apiBase
    ? `Đang chờ adapter LivePages kết nối tới <code>${escapeHtml(apiBase)}</code>.`
    : "Chế độ ngoại tuyến / chưa cấu hình <code>VITE_API_URL</code> — phần dữ liệu máy chủ sẽ hiển thị khi online.";

  return `
    <div class="wiki-panel">
      <h2>${escapeHtml(meta.icon)} ${escapeHtml(meta.label)}</h2>
      <p>${escapeHtml(meta.description ?? "")}</p>
      <div class="wiki-notice">${offlineHint}</div>
    </div>
  `;
}

const changelogAfterRenderBinders = new WeakMap<
  NonNullable<WikiAppConfig["liveAdapters"]>,
  (root: ParentNode) => void
>();

function renderLiveLoadingState(section: "codes" | "events" | "leaderboard" | "changelog"): string {
  const meta = getWikiSidebarMeta(section);
  return `
    <section class="wiki-live-page wiki-loading-state" data-live-loading="${escapeWikiHtml(section)}" role="status" aria-live="polite">
      <header class="wiki-page-header">
        <div>
          <span class="wiki-status-chip">⏳ ĐANG TẢI DỮ LIỆU</span>
          <h1>${escapeWikiHtml(meta.icon)} ${escapeWikiHtml(meta.label)}</h1>
          <p>Đang đồng bộ dữ liệu mới nhất cho mục <strong>${escapeWikiHtml(meta.label)}</strong>...</p>
        </div>
      </header>
      <div class="wiki-panel wiki-skeleton-panel" aria-hidden="true">
        <div class="wiki-skeleton-line is-wide"></div>
        <div class="wiki-skeleton-line"></div>
        <div class="wiki-skeleton-line is-short"></div>
      </div>
    </section>
  `.trim();
}

/**
 * Creates and mounts the responsive 16-bit PIXTEL Wiki Shell into `container`.
 */
export function createWikiApp(container: HTMLElement, config: WikiAppConfig = {}): WikiAppController {
  const doc = config.doc ?? globalThis.document;
  const win = config.win ?? (typeof globalThis.window !== "undefined" ? globalThis.window : undefined);
  const storage = getSafeStorage(config, win);
  const fetchImpl = config.fetchImpl ?? globalThis.fetch;
  const resolveApiBase = (): string =>
    (config.apiBase !== undefined ? config.apiBase : getApiBase() ?? "").trim().replace(/\/+$/, "");
  const gameUrl = config.gameUrl ?? "../";
  const catalogUrl = config.catalogUrl ?? "../data/wiki-catalog.json";
  const changelogUrl = config.changelogUrl ?? "../data/wiki-changelog.json";
  const bindGlobalEvents = config.bindGlobalEvents !== false;

  ensureWikiStyles(doc);
  let activeFontPreset: UiFontScalePreset = applyUiFontScale(loadUiFontScale(storage), doc, storage).preset;

  const initialHash = win?.location?.hash ?? "#home";
  const state: WikiAppState = {
    route: parseWikiHash(initialHash),
    showSpoilers: loadSpoilerPreference(storage),
    revealedSpoilerIds: new Set<string>(),
    mobileNavOpen: false,
    searchQuery: "",
    searchCategory: "all",
    searchFocused: false,
    catalog: config.catalog ?? null,
    catalogLoaded: config.catalog !== undefined,
    catalogError: null,
    guides: [...(config.guides ?? config.guidesAdapter?.guides ?? [])],
    changelogEntries: config.changelogEntries ?? null,
  };

  let searchIndex: WikiEntryRef[] = buildWikiSearchIndex(state.catalog, state.guides);
  let destroyed = false;
  let renderVersion = 0;

  // Render stable shell frame once so inputs never lose focus during incremental updates.
  const navHtml = SIDEBAR_GROUPS.map((group) => {
    const items = WIKI_SIDEBAR_ITEMS.filter((item) => item.group === group.id);
    return `
      <div class="wiki-nav-group">
        <div class="wiki-nav-group-label">${escapeWikiHtml(group.label)}</div>
        <div class="wiki-nav-list">
          ${items
            .map(
              (item) => `
            <a
              class="wiki-nav-link"
              href="${escapeWikiHtml(item.hash)}"
              data-wiki-nav="${escapeWikiHtml(item.id)}"
              data-wiki-route="${escapeWikiHtml(item.hash)}"
            >
              <span class="wiki-nav-icon" aria-hidden="true">${escapeWikiHtml(item.icon)}</span>
              <span>${escapeWikiHtml(item.label)}</span>
            </a>
          `
            )
            .join("")}
        </div>
      </div>
    `;
  }).join("");

  const searchCatOptionsHtml = SEARCH_FILTER_OPTIONS.map(
    (opt) => `<option value="${escapeWikiHtml(opt.id)}">${escapeWikiHtml(opt.label)}</option>`
  ).join("");

  container.innerHTML = `
    <div id="wiki-shell" class="wiki-shell">
      <header class="wiki-topbar">
        <div class="wiki-topbar-brand">
          <button
            id="wiki-menu-toggle"
            class="wiki-menu-btn"
            type="button"
            aria-label="Mở menu danh mục"
            aria-expanded="false"
            aria-controls="wiki-sidebar"
          >☰</button>
          <a class="wiki-logo-link" href="#home" data-wiki-route="#home">
            <span class="wiki-logo-badge">16-BIT</span>
            <span>PIXTEL WIKI</span>
          </a>
        </div>

        <div class="wiki-search-wrap" role="search">
          <div class="wiki-search-box">
            <span class="wiki-search-icon" aria-hidden="true">🔍</span>
            <input
              id="wiki-search-input"
              class="wiki-search-input"
              type="search"
              placeholder="Tìm vật phẩm, quái, bản đồ, kỹ năng, hướng dẫn..."
              aria-label="Tìm kiếm tức thì trên PIXTEL Wiki"
              autocomplete="off"
              spellcheck="false"
            />
            <button id="wiki-search-clear" class="wiki-search-clear hidden" type="button" aria-label="Xóa tìm kiếm">✕</button>
            <kbd class="wiki-kbd">/ · Ctrl+K</kbd>
          </div>
          <select id="wiki-search-category" class="wiki-search-cat" aria-label="Lọc danh mục tìm kiếm">
            ${searchCatOptionsHtml}
          </select>
          <div id="wiki-search-results" class="wiki-search-results hidden" role="listbox" aria-label="Kết quả tìm kiếm"></div>
        </div>

        <div class="wiki-topbar-controls">
          <div class="wiki-font-switch" role="group" aria-label="Cỡ chữ Wiki">
            <button class="wiki-font-btn" type="button" data-wiki-font-scale="sm" aria-pressed="true" title="Cỡ chữ nhỏ (100%)">100%</button>
            <button class="wiki-font-btn" type="button" data-wiki-font-scale="md" aria-pressed="false" title="Cỡ chữ vừa (115%)">115%</button>
            <button class="wiki-font-btn" type="button" data-wiki-font-scale="lg" aria-pressed="false" title="Cỡ chữ lớn (130%)">130%</button>
          </div>
          <button
            id="wiki-spoiler-toggle"
            class="wiki-px-btn is-spoiler-hidden"
            type="button"
            aria-pressed="true"
            title="Ẩn vật phẩm ẩn, công thức bí mật và nội dung Hồi V / hậu kỳ"
          ></button>
          <a class="wiki-px-btn is-cyan" href="${escapeWikiHtml(gameUrl)}">← Vào Game</a>
        </div>
      </header>

      <div class="wiki-body">
        <div id="wiki-sidebar-backdrop" class="wiki-sidebar-backdrop" aria-hidden="true"></div>
        <aside id="wiki-sidebar" class="wiki-sidebar" aria-label="Điều hướng PIXTEL Wiki">
          <a id="wiki-back-to-game" class="wiki-back-game" href="${escapeWikiHtml(gameUrl)}">← Quay lại Game</a>
          ${navHtml}
          <div class="wiki-sidebar-foot">
            <div><strong>Phím tắt:</strong> <code>/</code> hoặc <code>Ctrl+K</code> để tìm · <code>Esc</code> để đóng</div>
            <div id="wiki-sidebar-spoiler-note"></div>
          </div>
        </aside>

        <main id="wiki-main" class="wiki-main" tabindex="-1">
          <div class="wiki-container">
            <nav id="wiki-breadcrumb" class="wiki-breadcrumb" aria-label="Đường dẫn hiện tại"></nav>
            <div id="wiki-content"></div>
          </div>
        </main>
      </div>
    </div>
  `;

  const shellEl = container.querySelector("#wiki-shell") as HTMLElement;
  const menuBtn = container.querySelector("#wiki-menu-toggle") as HTMLButtonElement;
  const backdropEl = container.querySelector("#wiki-sidebar-backdrop") as HTMLElement;
  const searchInput = container.querySelector("#wiki-search-input") as HTMLInputElement;
  const searchClearBtn = container.querySelector("#wiki-search-clear") as HTMLButtonElement;
  const searchCategorySelect = container.querySelector("#wiki-search-category") as HTMLSelectElement;
  searchCategorySelect.value = state.searchCategory;
  const searchResultsEl = container.querySelector("#wiki-search-results") as HTMLElement;
  const spoilerToggleBtn = container.querySelector("#wiki-spoiler-toggle") as HTMLButtonElement;
  const sidebarSpoilerNoteEl = container.querySelector("#wiki-sidebar-spoiler-note") as HTMLElement;
  const contentEl = container.querySelector("#wiki-content") as HTMLElement;

  function syncChromeUi() {
    if (destroyed) return;
    shellEl.classList.toggle("nav-open", state.mobileNavOpen);
    menuBtn.setAttribute("aria-expanded", state.mobileNavOpen ? "true" : "false");

    const hideSpoilers = !state.showSpoilers;
    spoilerToggleBtn.classList.toggle("is-spoiler-hidden", hideSpoilers);
    spoilerToggleBtn.classList.toggle("is-spoiler-shown", !hideSpoilers);
    spoilerToggleBtn.setAttribute("aria-pressed", hideSpoilers ? "true" : "false");
    spoilerToggleBtn.textContent = hideSpoilers ? "🛡 Ẩn Spoiler: BẬT" : "👁 Ẩn Spoiler: TẮT";

    sidebarSpoilerNoteEl.textContent = hideSpoilers
      ? "Chế độ Ẩn Spoiler đang BẬT (che đồ ẩn & Hồi V)."
      : "Đang hiển thị toàn bộ nội dung Spoiler.";

    const navLinks = container.querySelectorAll("[data-wiki-nav]");
    navLinks.forEach((node) => {
      const id = node.getAttribute("data-wiki-nav");
      node.classList.toggle("active", id === state.route.navCategory);
    });

    const fontBtns = container.querySelectorAll("[data-wiki-font-scale]");
    fontBtns.forEach((btn) => {
      const preset = btn.getAttribute("data-wiki-font-scale");
      const active = preset === activeFontPreset;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });

    const bcEl = container.querySelector("#wiki-breadcrumb") as HTMLElement | null;
    if (bcEl) {
      const catMeta = getWikiSidebarMeta(state.route.navCategory);
      const sub = state.route.slug ?? state.route.id;
      bcEl.innerHTML = [
        `<a href="#home" data-wiki-route="#home">PIXTEL Wiki</a>`,
        `<span>›</span>`,
        `<a href="${escapeWikiHtml(catMeta.hash)}" data-wiki-route="${escapeWikiHtml(catMeta.hash)}">${escapeWikiHtml(catMeta.label)}</a>`,
        ...(sub ? [`<span>›</span>`, `<span>${escapeWikiHtml(sub)}</span>`] : []),
      ].join(" ");
    }
  }

  function renderSearchDropdown() {
    if (destroyed) return;
    const hasQuery = state.searchQuery.trim().length > 0;
    searchClearBtn.classList.toggle("hidden", !hasQuery);

    const shouldShow = state.searchFocused && (hasQuery || state.searchCategory !== "all");
    if (!shouldShow) {
      searchResultsEl.classList.add("hidden");
      searchResultsEl.innerHTML = "";
      return;
    }

    const results = searchWikiEntries(searchIndex, state.searchQuery, {
      category: state.searchCategory,
      showSpoilers: state.showSpoilers,
      revealedIds: state.revealedSpoilerIds,
      limit: 18,
    });

    const header = `
      <div class="wiki-search-meta">
        <span>Tìm thấy <strong>${results.length}</strong> kết quả${hasQuery ? ` cho “${escapeWikiHtml(state.searchQuery.trim())}”` : ""}</span>
        <span>${state.showSpoilers ? "Spoiler: Hiện" : "Spoiler: Đang Ẩn"}</span>
      </div>
    `;

    const body =
      results.length === 0
        ? `<div class="wiki-search-meta">Không có kết quả phù hợp. Thử từ khóa khác hoặc chuyển danh mục “Tất cả mục”.</div>`
        : results
            .map(
              (res) => `
          <button
            type="button"
            class="wiki-search-item"
            role="option"
            data-wiki-route="${escapeWikiHtml(res.entry.route)}"
          >
            <span>
              <span class="wiki-search-item-title">${escapeWikiHtml(res.displayTitle)}</span>
              <span class="wiki-search-item-sub">${escapeWikiHtml(res.displaySubtitle)}</span>
            </span>
            <span class="wiki-badge">${escapeWikiHtml(res.displayBadge)}</span>
          </button>
        `
            )
            .join("");

    searchResultsEl.innerHTML = `${header}${body}`;
    searchResultsEl.classList.remove("hidden");
  }

  function buildRenderContext(): WikiRenderContext {
    return {
      route: state.route,
      catalog: state.catalog,
      catalogLoaded: state.catalogLoaded,
      catalogError: state.catalogError,
      guides: state.guides,
      showSpoilers: state.showSpoilers,
      revealedSpoilerIds: state.revealedSpoilerIds,
      apiBase: resolveApiBase(),
      fetchImpl: fetchImpl ?? (async () => new Response("{}", { status: 503 })),
      escapeHtml: escapeWikiHtml,
      navigate: (target) => {
        void controller.navigate(target);
      },
    };
  }

  async function renderMainContent(): Promise<void> {
    const version = ++renderVersion;
    const ctx = buildRenderContext();
    const { route } = state;

    if (
      !destroyed &&
      ((route.section === "codes" && Boolean(config.liveAdapters?.renderCodes)) ||
        (route.section === "events" && Boolean(config.liveAdapters?.renderEvents)) ||
        (route.section === "leaderboard" && Boolean(config.liveAdapters?.renderLeaderboard)) ||
        (route.section === "changelog" && Boolean(config.liveAdapters?.renderChangelog)))
    ) {
      contentEl.innerHTML = renderLiveLoadingState(route.section);
    }

    let html = "";
    try {
      if (route.section === "home") {
        html = renderFallbackHome(ctx);
      } else if (route.section === "item" && route.id) {
        html = config.catalogRenderer?.renderItemDetail
          ? await config.catalogRenderer.renderItemDetail(route.id, ctx)
          : renderFallbackDetail("item", route.id, ctx);
      } else if (route.section === "enemy" && route.id) {
        html = config.catalogRenderer?.renderEnemyDetail
          ? await config.catalogRenderer.renderEnemyDetail(route.id, ctx)
          : renderFallbackDetail("enemy", route.id, ctx);
      } else if (route.section === "map" && route.id) {
        html = config.catalogRenderer?.renderMapDetail
          ? await config.catalogRenderer.renderMapDetail(route.id, ctx)
          : renderFallbackDetail("map", route.id, ctx);
      } else if (isCatalogSection(route.section)) {
        html = config.catalogRenderer?.renderSection
          ? await config.catalogRenderer.renderSection(route.section, ctx)
          : renderFallbackCatalogSection(route.section, ctx);
      } else if (route.section === "guide") {
        const guide = state.guides.find((g) => g.slug === route.slug);
        if (config.guidesAdapter?.renderGuideDetail) {
          html = await config.guidesAdapter.renderGuideDetail(route.slug ?? "", guide, ctx);
        } else if (guide && config.guidesAdapter?.renderGuideHtml) {
          html = `<article class="wiki-panel wiki-prose">${config.guidesAdapter.renderGuideHtml(guide.slug, guide)}</article>`;
        } else {
          html = renderFallbackGuides(route.slug, ctx);
        }
      } else if (route.section === "guides") {
        html = config.guidesAdapter?.renderGuideList
          ? await config.guidesAdapter.renderGuideList(ctx)
          : renderFallbackGuides(undefined, ctx);
      } else if (route.section === "codes") {
        html = config.liveAdapters?.renderCodes
          ? await config.liveAdapters.renderCodes(ctx)
          : renderFallbackLiveSection("codes", ctx, state.changelogEntries);
      } else if (route.section === "events") {
        html = config.liveAdapters?.renderEvents
          ? await config.liveAdapters.renderEvents(ctx)
          : renderFallbackLiveSection("events", ctx, state.changelogEntries);
      } else if (route.section === "leaderboard") {
        html = config.liveAdapters?.renderLeaderboard
          ? await config.liveAdapters.renderLeaderboard(ctx)
          : renderFallbackLiveSection("leaderboard", ctx, state.changelogEntries);
      } else if (route.section === "changelog") {
        html = config.liveAdapters?.renderChangelog
          ? await config.liveAdapters.renderChangelog(ctx)
          : renderFallbackLiveSection("changelog", ctx, state.changelogEntries);
      } else {
        html = renderFallbackHome(ctx);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      html = `<div class="wiki-panel"><div class="wiki-notice is-warn">Không thể hiển thị mục này: ${escapeWikiHtml(msg)}</div></div>`;
    }

    if (destroyed || version !== renderVersion) return;
    contentEl.innerHTML = html;

    if (route.section === "changelog" && config.liveAdapters) {
      changelogAfterRenderBinders.get(config.liveAdapters)?.(contentEl);
    }

    const meta = getWikiSidebarMeta(route.navCategory);
    const title = route.id || route.slug ? `${route.slug ?? route.id} — ${meta.label} · PIXTEL Wiki` : `${meta.label} — PIXTEL Wiki`;
    const description = meta.description ?? "Bách khoa toàn thư PIXTEL 16-bit Open-World Action RPG.";
    if (doc && typeof doc.title === "string") {
      doc.title = title;
    }
    config.onRouteMeta?.(route, title, description);
  }

  async function loadOptionalData(): Promise<void> {
    if (config.catalog === undefined) {
      try {
        let loaded: WikiCatalogData | null = null;
        if (config.loadCatalog) {
          loaded = await config.loadCatalog();
        } else if (fetchImpl) {
          const res = await fetchImpl(catalogUrl, { headers: { Accept: "application/json" } });
          if (res.ok) {
            loaded = (await res.json()) as WikiCatalogData;
          } else {
            state.catalogError = `HTTP ${res.status}`;
          }
        }
        state.catalog = loaded;
      } catch (err) {
        state.catalogError = err instanceof Error ? err.message : "Lỗi tải catalog";
      } finally {
        state.catalogLoaded = true;
      }
    }

    if (state.guides.length === 0 && config.guidesAdapter?.loadGuides) {
      try {
        state.guides = await config.guidesAdapter.loadGuides();
      } catch {
        // Keep empty guides fallback cleanly
      }
    }

    if (state.changelogEntries === null && !config.liveAdapters?.renderChangelog && fetchImpl) {
      try {
        const res = await fetchImpl(changelogUrl, { headers: { Accept: "application/json" } });
        if (res.ok) {
          const raw = (await res.json()) as { entries?: WikiChangelogEntry[] } | WikiChangelogEntry[];
          state.changelogEntries = Array.isArray(raw) ? raw : raw.entries ?? [];
        }
      } catch {
        // Optional changelog JSON unavailable in standalone mode
      }
    }

    searchIndex = buildWikiSearchIndex(state.catalog, state.guides);
  }

  const closestWithAttr = (node: HTMLElement | null, attr: string): HTMLElement | null => {
    if (!node) return null;
    if (typeof node.closest === "function") {
      return node.closest(`[${attr}]`);
    }
    let cur: HTMLElement | null = node;
    while (cur) {
      if (typeof cur.getAttribute === "function" && cur.getAttribute(attr) !== null) {
        return cur;
      }
      cur = cur.parentElement ?? null;
    }
    return null;
  };

  const onContainerClick = (ev: Event) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    const toggleSpBtn = closestWithAttr(target, "data-toggle-spoilers");
    if (toggleSpBtn) {
      ev.preventDefault?.();
      void controller.toggleSpoilers();
      return;
    }

    const fontScaleBtn = closestWithAttr(target, "data-wiki-font-scale");
    if (fontScaleBtn) {
      ev.preventDefault?.();
      const preset = fontScaleBtn.getAttribute("data-wiki-font-scale") as UiFontScalePreset | null;
      if (preset) {
        activeFontPreset = applyUiFontScale(preset, doc, storage).preset;
        syncChromeUi();
      }
      return;
    }

    const revealBtn = closestWithAttr(target, "data-reveal-spoiler");
    if (revealBtn) {
      ev.preventDefault?.();
      const key = revealBtn.getAttribute("data-reveal-spoiler");
      if (key) void controller.revealSpoilerEntry(key);
      return;
    }

    const refreshEl = closestWithAttr(target, "data-wiki-action");
    if (refreshEl?.getAttribute("data-wiki-action") === "refresh") {
      ev.preventDefault?.();
      void renderMainContent();
      return;
    }

    const copyBtn = closestWithAttr(target, "data-copy-code");
    if (copyBtn) {
      const code = copyBtn.getAttribute("data-copy-code") ?? "";
      if (code) {
        const nav = typeof navigator !== "undefined" ? navigator : undefined;
        if (nav?.clipboard && typeof nav.clipboard.writeText === "function") {
          void nav.clipboard.writeText(code).catch(() => undefined);
        }
        copyBtn.textContent = `Đã chép: ${code}`;
      }
      return;
    }

    const routeEl = closestWithAttr(target, "data-wiki-route");
    if (routeEl) {
      const targetRoute = routeEl.getAttribute("data-wiki-route");
      if (targetRoute) {
        ev.preventDefault?.();
        state.mobileNavOpen = false;
        state.searchFocused = false;
        renderSearchDropdown();
        void controller.navigate(targetRoute);
      }
    }
  };

  const onMenuClick = () => {
    controller.setMobileNavOpen(!state.mobileNavOpen);
  };

  const onBackdropClick = () => {
    controller.setMobileNavOpen(false);
  };

  const onSpoilerClick = () => {
    void controller.toggleSpoilers();
  };

  const onSearchInput = () => {
    controller.setSearchQuery(searchInput.value);
  };

  const onSearchFocus = () => {
    state.searchFocused = searchInput.value.trim().length > 0;
    renderSearchDropdown();
  };

  const onSearchCategoryChange = () => {
    const chosen = (searchCategorySelect.value || "all") as WikiNavCategoryId | "all";
    controller.setSearchQuery(searchInput.value, chosen);
  };

  const onSearchClear = () => {
    searchInput.value = "";
    state.searchQuery = "";
    state.searchFocused = false;
    renderSearchDropdown();
    searchInput.focus?.();
  };

  const onHashChange = () => {
    if (destroyed) return;
    const nextHash = win?.location?.hash ?? "#home";
    state.route = parseWikiHash(nextHash);
    state.mobileNavOpen = false;
    state.searchFocused = false;
    renderSearchDropdown();
    syncChromeUi();
    void renderMainContent();
  };

  const onGlobalKeyDown = (ev: KeyboardEvent) => {
    if (destroyed) return;
    const key = ev.key?.toLowerCase();
    if ((ev.ctrlKey || ev.metaKey) && key === "k") {
      ev.preventDefault?.();
      controller.focusSearch();
      return;
    }
    const activeTag = (doc.activeElement as HTMLElement | null)?.tagName?.toLowerCase() ?? "";
    const isTyping = activeTag === "input" || activeTag === "textarea" || activeTag === "select";
    if (!isTyping && ev.key === "/" && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      ev.preventDefault?.();
      controller.focusSearch();
      return;
    }
    if (ev.key === "Escape") {
      state.searchFocused = false;
      state.mobileNavOpen = false;
      renderSearchDropdown();
      syncChromeUi();
    }
  };

  const onDocClickOutsideSearch = (ev: Event) => {
    const target = ev.target as Node | null;
    const wrap = container.querySelector(".wiki-search-wrap");
    if (wrap && target && !wrap.contains(target)) {
      state.searchFocused = false;
      renderSearchDropdown();
    }
  };

  container.addEventListener("click", onContainerClick);
  menuBtn.addEventListener("click", onMenuClick);
  backdropEl.addEventListener("click", onBackdropClick);
  spoilerToggleBtn.addEventListener("click", onSpoilerClick);
  searchInput.addEventListener("input", onSearchInput);
  searchInput.addEventListener("focus", onSearchFocus);
  searchCategorySelect.addEventListener("change", onSearchCategoryChange);
  searchClearBtn.addEventListener("click", onSearchClear);

  if (bindGlobalEvents && win) {
    win.addEventListener?.("hashchange", onHashChange);
    doc.addEventListener?.("keydown", onGlobalKeyDown as EventListener);
    doc.addEventListener?.("click", onDocClickOutsideSearch);
  }

  const controller: WikiAppController = {
    getState: () => ({
      ...state,
      revealedSpoilerIds: new Set(state.revealedSpoilerIds),
    }),
    navigate: async (hashOrRoute: string) => {
      const next = parseWikiHash(hashOrRoute);
      state.route = next;
      state.mobileNavOpen = false;
      state.searchFocused = false;
      renderSearchDropdown();
      if (win?.location && win.location.hash !== next.normalizedHash) {
        win.location.hash = next.normalizedHash;
      }
      syncChromeUi();
      await renderMainContent();
    },
    setShowSpoilers: async (show: boolean) => {
      state.showSpoilers = show;
      saveSpoilerPreference(show, storage);
      syncChromeUi();
      renderSearchDropdown();
      await renderMainContent();
    },
    toggleSpoilers: async () => {
      await controller.setShowSpoilers(!state.showSpoilers);
    },
    revealSpoilerEntry: async (entryKey: string) => {
      state.revealedSpoilerIds.add(entryKey);
      renderSearchDropdown();
      await renderMainContent();
    },
    setMobileNavOpen: (open: boolean) => {
      state.mobileNavOpen = open;
      syncChromeUi();
    },
    setSearchQuery: (query: string, category?: WikiNavCategoryId | "all") => {
      state.searchQuery = query;
      const categoryChanged = category !== undefined && category !== state.searchCategory;
      if (category !== undefined) {
        state.searchCategory = category;
        searchCategorySelect.value = category;
      }
      if (searchInput.value !== query) searchInput.value = query;
      const hasQuery = query.trim().length > 0;
      state.searchFocused = hasQuery || (categoryChanged && state.searchCategory !== "all");
      renderSearchDropdown();
    },
    focusSearch: () => {
      searchInput.focus?.();
      searchInput.select?.();
      state.searchFocused = state.searchQuery.trim().length > 0;
      renderSearchDropdown();
    },
    reloadData: async () => {
      await loadOptionalData();
      renderSearchDropdown();
      await renderMainContent();
    },
    render: async () => {
      syncChromeUi();
      renderSearchDropdown();
      await renderMainContent();
    },
    destroy: () => {
      destroyed = true;
      container.removeEventListener("click", onContainerClick);
      menuBtn.removeEventListener("click", onMenuClick);
      backdropEl.removeEventListener("click", onBackdropClick);
      spoilerToggleBtn.removeEventListener("click", onSpoilerClick);
      searchInput.removeEventListener("input", onSearchInput);
      searchInput.removeEventListener("focus", onSearchFocus);
      searchCategorySelect.removeEventListener("change", onSearchCategoryChange);
      searchClearBtn.removeEventListener("click", onSearchClear);
      if (bindGlobalEvents && win) {
        win.removeEventListener?.("hashchange", onHashChange);
        doc.removeEventListener?.("keydown", onGlobalKeyDown as EventListener);
        doc.removeEventListener?.("click", onDocClickOutsideSearch);
      }
    },
  };

  syncChromeUi();
  void (async () => {
    await renderMainContent();
    await loadOptionalData();
    if (!destroyed) {
      syncChromeUi();
      renderSearchDropdown();
      await renderMainContent();
    }
  })();

  return controller;
}

const DEFAULT_WIKI_GUIDES: WikiGuideDoc[] = WIKI_GUIDES.map((g) => ({
  slug: g.slug,
  title: g.title,
  summary: g.subtitle,
  category: g.category,
  order: g.order,
  readingTimeMin: g.readTimeMinutes,
  tags: [...g.tags],
  updatedAt: g.updatedAt,
  markdown: g.markdown,
}));

function createDefaultGuidesAdapter(): NonNullable<WikiAppConfig["guidesAdapter"]> {
  return {
    guides: DEFAULT_WIKI_GUIDES,
    renderGuideList: () => renderGuidesIndexHtml(),
    renderGuideDetail: (slug) => `<article class="wiki-panel wiki-prose">${renderGuideHtml(slug)}</article>`,
    renderGuideHtml: (slug) => renderGuideHtml(slug),
  };
}

function createDefaultLiveAdapters(targetDoc?: Document): NonNullable<WikiAppConfig["liveAdapters"]> {
  let cachedChangelog: LiveWikiChangelogPayload | null = null;
  const filterState = { versionGroup: "all", query: "" };

  const toLiveCtx = (ctx: WikiRenderContext): LivePageContext => ({
    apiBase: ctx.apiBase,
    fetchImpl: ctx.fetchImpl as LivePageContext["fetchImpl"],
  });

  const bindChangelogInteractions = (rootNode: ParentNode) => {
    const queryRoot: ParentNode | undefined =
      typeof rootNode?.querySelector === "function"
        ? rootNode
        : targetDoc ?? (typeof globalThis.document !== "undefined" ? globalThis.document : undefined);
    if (!cachedChangelog || !queryRoot || typeof queryRoot.querySelector !== "function") return;
    const payload = cachedChangelog;
    const selectEl = queryRoot.querySelector("[data-changelog-version]") as HTMLSelectElement | null;
    const searchEl = queryRoot.querySelector("[data-changelog-search]") as HTMLInputElement | null;
    const pillEls =
      typeof queryRoot.querySelectorAll === "function"
        ? Array.from(queryRoot.querySelectorAll("[data-version-filter]"))
        : [];

    const syncActivePills = (vg: string) => {
      pillEls.forEach((pill) => {
        pill.classList?.toggle?.("is-active", pill.getAttribute("data-version-filter") === vg);
      });
    };

    const updateList = () => {
      const filtered = filterChangelogEntries(payload.entries, filterState);
      const listEl = queryRoot.querySelector("[data-changelog-list]");
      const countEl = queryRoot.querySelector("[data-changelog-count]");
      if (listEl) listEl.innerHTML = renderChangelogEntriesListHtml(filtered);
      if (countEl) countEl.textContent = `Hiển thị ${filtered.length} / ${payload.totalEntries} bản ghi`;
    };

    if (selectEl) {
      selectEl.value = filterState.versionGroup;
      selectEl.addEventListener("change", () => {
        filterState.versionGroup = selectEl.value;
        syncActivePills(filterState.versionGroup);
        updateList();
      });
    }
    if (searchEl) {
      if (searchEl.value !== filterState.query) searchEl.value = filterState.query;
      searchEl.addEventListener("input", () => {
        filterState.query = searchEl.value;
        updateList();
      });
    }
    pillEls.forEach((pill) => {
      pill.addEventListener("click", () => {
        filterState.versionGroup = pill.getAttribute("data-version-filter") ?? "all";
        if (selectEl) selectEl.value = filterState.versionGroup;
        syncActivePills(filterState.versionGroup);
        updateList();
      });
    });
  };

  const adapters: NonNullable<WikiAppConfig["liveAdapters"]> = {
    renderCodes: async (ctx) => (await loadLiveWikiPage("codes", toLiveCtx(ctx))).html,
    renderEvents: async (ctx) => (await loadLiveWikiPage("events", toLiveCtx(ctx))).html,
    renderLeaderboard: async (ctx) => (await loadLiveWikiPage("leaderboard", toLiveCtx(ctx))).html,
    renderChangelog: async (ctx) => {
      const clState = await loadChangelogPage({ ...toLiveCtx(ctx), changelogData: cachedChangelog });
      if (clState.status === "live" && clState.payload) {
        cachedChangelog = clState.payload;
      }
      return renderChangelogHtml(clState, filterState);
    },
  };

  changelogAfterRenderBinders.set(adapters, bindChangelogInteractions);
  return adapters;
}

export function mountWikiApp(config: WikiAppConfig = {}): WikiAppController | null {
  const doc = config.doc ?? globalThis.document;
  if (!doc) return null;
  const root = doc.getElementById("wiki-app");
  if (!root) return null;
  return createWikiApp(root, {
    ...config,
    guides: config.guides ?? DEFAULT_WIKI_GUIDES,
    guidesAdapter: config.guidesAdapter ?? createDefaultGuidesAdapter(),
    catalogRenderer: config.catalogRenderer ?? createCatalogRendererAdapter(),
    liveAdapters: config.liveAdapters ?? createDefaultLiveAdapters(doc),
    onRouteMeta:
      config.onRouteMeta ??
      ((route, title, description) => {
        applyWikiSeoMeta(title, description, route.normalizedHash);
      }),
  });
}

// Browser-only bootstrap: skips `.css` import & auto-mount when executed in Node (`tsx` tests).
const isNodeRuntime = typeof process !== "undefined" && Boolean(process.versions?.node);
if (!isNodeRuntime && typeof window !== "undefined" && typeof document !== "undefined") {
  void import("@fontsource-variable/pixelify-sans").catch(() => {});
  void import("@fontsource/be-vietnam-pro/400.css").catch(() => {});
  void import("@fontsource/be-vietnam-pro/500.css").catch(() => {});
  void import("@fontsource/be-vietnam-pro/600.css").catch(() => {});
  void import("@fontsource/be-vietnam-pro/700.css").catch(() => {});
  const start = () => {
    mountWikiApp();
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
}
