import type {
  WikiNavCategoryId,
  WikiRoute,
  WikiRouteSection,
  WikiSidebarItem,
} from "./wikiTypes";

export const WIKI_SIDEBAR_ITEMS: readonly WikiSidebarItem[] = [
  {
    id: "home",
    label: "Trang Chủ",
    shortLabel: "Trang Chủ",
    icon: "🏠",
    hash: "#home",
    group: "overview",
    description: "Tổng quan Aethel-16, lối tắt tra cứu & trạng thái dữ liệu",
  },
  {
    id: "items",
    label: "Vật Phẩm",
    shortLabel: "Vật Phẩm",
    icon: "⚔",
    hash: "#items",
    group: "encyclopedia",
    description: "Trang bị 5 Tier, Độc Lạ, Theo Mùa, Tiêu hao & Cổ vật ẩn",
  },
  {
    id: "enemies",
    label: "Quái & Boss",
    shortLabel: "Quái & Boss",
    icon: "👾",
    hash: "#enemies",
    group: "encyclopedia",
    description: "27 loài quái vật, tinh anh, Giáp Trắng & 8 Boss vùng đất/Thánh Điện",
  },
  {
    id: "maps",
    label: "Bản Đồ & Drop",
    shortLabel: "Bản Đồ",
    icon: "🗺",
    hash: "#maps",
    group: "encyclopedia",
    description: "10 bản đồ, 8 cổng niêm phong, mỏ quặng, rương & bảng tỷ lệ rơi",
  },
  {
    id: "classes",
    label: "Class & Kỹ Năng",
    shortLabel: "Class",
    icon: "🛡",
    hash: "#classes",
    group: "encyclopedia",
    description: "5 Class anh hùng, Tuyệt Kỹ [Q] & 54 Kỹ Năng Vũ Khí [E]",
  },
  {
    id: "elements",
    label: "Nguyên Tố & Phản Ứng",
    shortLabel: "Nguyên Tố",
    icon: "✦",
    hash: "#elements",
    group: "encyclopedia",
    description: "9 Nguyên Tố & Ma trận 28+1 Phản Ứng Cộng Hưởng",
  },
  {
    id: "forge",
    label: "Ma Trận Lò Rèn",
    shortLabel: "Lò Rèn",
    icon: "⚒",
    hash: "#forge",
    group: "encyclopedia",
    description: "Công thức chế tạo, cường hóa +0→+10, khảm Sắc Tố & Đổi Mệnh",
  },
  {
    id: "quests",
    label: "Nhiệm Vụ",
    shortLabel: "Nhiệm Vụ",
    icon: "📜",
    hash: "#quests",
    group: "encyclopedia",
    description: "Chính tuyến Hồi I–V, phụ tuyến & Bảng Truy Nã lặp lại",
  },
  {
    id: "lore",
    label: "Bia Ký (Lore)",
    shortLabel: "Bia Ký",
    icon: "🗿",
    hash: "#lore",
    group: "encyclopedia",
    description: "Biên Niên Sử Đại Phân Rã Trắng, 8 Bia Ký & Bệ Thử Thách",
  },
  {
    id: "guides",
    label: "Hướng Dẫn",
    shortLabel: "Hướng Dẫn",
    icon: "📖",
    hash: "#guides",
    group: "guides",
    description: "Cẩm nang 7 ngày đầu, mẹo chiến đấu, build Class & FAQ",
  },
  {
    id: "codes",
    label: "Gift Code",
    shortLabel: "Gift Code",
    icon: "🎁",
    hash: "#codes",
    group: "live",
    description: "Mã quà tặng đang mở & hướng dẫn nhập Gift Code trong game",
  },
  {
    id: "events",
    label: "Sự Kiện",
    shortLabel: "Sự Kiện",
    icon: "🎉",
    hash: "#events",
    group: "live",
    description: "Sự kiện LiveOps trực tiếp, nhiệm vụ điểm & Shop đổi quà",
  },
  {
    id: "leaderboard",
    label: "Bảng Xếp Hạng",
    shortLabel: "BXH",
    icon: "🏆",
    hash: "#leaderboard",
    group: "live",
    description: "Top Bang Hội & Chiến Binh Aethel-16 theo máy chủ",
  },
  {
    id: "changelog",
    label: "Changelog",
    shortLabel: "Changelog",
    icon: "📝",
    hash: "#changelog",
    group: "live",
    description: "Nhật ký cập nhật phiên bản trích xuất từ DEV_LOG",
  },
];

const NAV_CATEGORY_SET = new Set<string>(WIKI_SIDEBAR_ITEMS.map((item) => item.id));

const SECTION_ALIASES: Record<string, WikiRouteSection> = {
  "": "home",
  index: "home",
  trangchu: "home",
  item: "item",
  items: "items",
  vatpham: "items",
  enemy: "enemy",
  enemies: "enemies",
  boss: "enemies",
  bosses: "enemies",
  quai: "enemies",
  map: "map",
  maps: "maps",
  bando: "maps",
  drops: "maps",
  class: "classes",
  classes: "classes",
  skill: "classes",
  skills: "classes",
  element: "elements",
  elements: "elements",
  reaction: "elements",
  reactions: "elements",
  forge: "forge",
  recipe: "forge",
  recipes: "forge",
  craft: "forge",
  quest: "quests",
  quests: "quests",
  lore: "lore",
  biaky: "lore",
  guide: "guide",
  guides: "guides",
  huongdan: "guides",
  code: "codes",
  codes: "codes",
  giftcode: "codes",
  giftcodes: "codes",
  event: "events",
  events: "events",
  sukien: "events",
  leaderboard: "leaderboard",
  rankings: "leaderboard",
  bxh: "leaderboard",
  changelog: "changelog",
  updates: "changelog",
};

const DETAIL_TO_CATEGORY: Record<"item" | "enemy" | "map" | "guide", WikiNavCategoryId> = {
  item: "items",
  enemy: "enemies",
  map: "maps",
  guide: "guides",
};

const LIST_TO_DETAIL: Record<string, "item" | "enemy" | "map" | "guide"> = {
  items: "item",
  item: "item",
  enemies: "enemy",
  enemy: "enemy",
  maps: "map",
  map: "map",
  guides: "guide",
  guide: "guide",
};

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function parseQueryString(rawQuery: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!rawQuery) return out;
  for (const part of rawQuery.split("&")) {
    if (!part) continue;
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) {
      out[safeDecode(part)] = "1";
    } else {
      const key = safeDecode(part.slice(0, eqIdx)).trim();
      const value = safeDecode(part.slice(eqIdx + 1)).trim();
      if (key) out[key] = value;
    }
  }
  return out;
}

function serializeQueryString(query?: Record<string, string>): string {
  if (!query) return "";
  const entries = Object.entries(query).filter(([, v]) => v !== undefined && v !== "");
  if (entries.length === 0) return "";
  return (
    "?" +
    entries
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join("&")
  );
}

/**
 * Parses a location hash (e.g. `#item/wpn_starter`, `#guide/first-7-days`, `#maps?tier=2`)
 * into a normalized `WikiRoute`. Never throws and always works statically on Cloudflare/GitLab Pages (`/wiki/`).
 */
export function parseWikiHash(rawHash = ""): WikiRoute {
  const cleaned = rawHash.trim().replace(/^#/, "").replace(/^\/+/, "");
  const qIndex = cleaned.indexOf("?");
  const pathPart = (qIndex >= 0 ? cleaned.slice(0, qIndex) : cleaned).replace(/\/+$/, "");
  const queryPart = qIndex >= 0 ? cleaned.slice(qIndex + 1) : "";
  const query = parseQueryString(queryPart);

  const segments = pathPart ? pathPart.split("/").filter(Boolean) : [];
  const rawHead = (segments[0] ?? "").toLowerCase();
  const rawParam = segments[1] ? safeDecode(segments[1]).trim() : undefined;

  const aliased = SECTION_ALIASES[rawHead] ?? "home";

  // Detail route when a second path segment exists (e.g. `#items/wpn_starter` -> `#item/wpn_starter`)
  if (rawParam) {
    const detailSection = LIST_TO_DETAIL[aliased];
    if (detailSection === "guide") {
      const slug = rawParam;
      const normalizedHash = buildWikiHash("guide", slug, query);
      return {
        section: "guide",
        navCategory: "guides",
        slug,
        query,
        rawHash,
        normalizedHash,
      };
    }
    if (detailSection) {
      const navCategory = DETAIL_TO_CATEGORY[detailSection];
      const normalizedHash = buildWikiHash(detailSection, rawParam, query);
      return {
        section: detailSection,
        navCategory,
        id: rawParam,
        query,
        rawHash,
        normalizedHash,
      };
    }
    // Category with optional target sub-id (e.g. `#quests/q_intro_slime` or `#lore/lore_town_prism`)
    const navCategory = NAV_CATEGORY_SET.has(aliased) ? (aliased as WikiNavCategoryId) : "home";
    const normalizedHash = buildWikiHash(navCategory, rawParam, query);
    return {
      section: navCategory,
      navCategory,
      id: rawParam,
      query,
      rawHash,
      normalizedHash,
    };
  }

  // Detail section keyword with missing ID falls back cleanly to its list category
  if (aliased === "item" || aliased === "enemy" || aliased === "map" || aliased === "guide") {
    const fallbackCategory = DETAIL_TO_CATEGORY[aliased];
    return {
      section: fallbackCategory,
      navCategory: fallbackCategory,
      query,
      rawHash,
      normalizedHash: buildWikiHash(fallbackCategory, undefined, query),
    };
  }

  const navCategory = NAV_CATEGORY_SET.has(aliased) ? (aliased as WikiNavCategoryId) : "home";
  return {
    section: navCategory,
    navCategory,
    query,
    rawHash,
    normalizedHash: buildWikiHash(navCategory, undefined, query),
  };
}

/**
 * Builds a canonical `#section` or `#section/<id>` hash string for static Wiki routing.
 */
export function buildWikiHash(
  target: WikiRouteSection | Partial<WikiRoute>,
  idOrQuery?: string | Record<string, string>,
  queryArg?: Record<string, string>
): string {
  let section: WikiRouteSection = "home";
  let entityId: string | undefined;
  let query: Record<string, string> | undefined;

  if (typeof target === "string") {
    section = target;
    if (typeof idOrQuery === "string") {
      entityId = idOrQuery.trim() || undefined;
      query = queryArg;
    } else {
      query = idOrQuery;
    }
  } else {
    section = target.section ?? target.navCategory ?? "home";
    entityId = (target.slug ?? target.id)?.trim() || undefined;
    query = target.query;
  }

  if ((section === "item" || section === "enemy" || section === "map" || section === "guide") && !entityId) {
    section = DETAIL_TO_CATEGORY[section];
  }

  const base = entityId ? `#${section}/${encodeURIComponent(entityId)}` : `#${section}`;
  return `${base}${serializeQueryString(query)}`;
}

export function getWikiSidebarMeta(category: WikiNavCategoryId): WikiSidebarItem {
  return WIKI_SIDEBAR_ITEMS.find((item) => item.id === category) ?? WIKI_SIDEBAR_ITEMS[0];
}

export function isValidWikiSection(rawSection: string): boolean {
  const key = rawSection.trim().replace(/^#/, "").toLowerCase();
  return Object.prototype.hasOwnProperty.call(SECTION_ALIASES, key);
}
