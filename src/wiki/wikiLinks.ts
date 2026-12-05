export const DEFAULT_PRODUCTION_SITE_URL = "https://pixtel.pages.dev/";
export const DEFAULT_WIKI_TITLE = "PIXTEL Wiki — Từ Điển & Cẩm Nang Aethel-16";
export const DEFAULT_WIKI_DESCRIPTION =
  "Cẩm nang tra cứu PIXTEL 16-bit: vật phẩm, quái & Boss, tỷ lệ rơi đồ theo bản đồ, 9 nguyên tố, lò rèn, hướng dẫn tân thủ, Gift Code và sự kiện.";

export interface WikiSeoMetaResult {
  title: string;
  description: string;
  route: string;
  url: string;
  canonicalUrl: string;
}

/**
 * Normalizes a Wiki hash route into a clean segment path (e.g. `item/wpn_starter`, `codes`).
 */
export function normalizeWikiRoute(route?: string): string {
  if (!route) return "";
  const stripped = route.trim().replace(/^[#/]+/, "").replace(/\/+$/, "");
  if (!stripped) return "";
  return stripped
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) =>
      /^[A-Za-z0-9_.-]+$/.test(segment) ? segment : encodeURIComponent(segment)
    )
    .join("/");
}

function resolveBaseWikiPrefix(baseHref?: string): string {
  const raw =
    baseHref !== undefined
      ? baseHref.trim()
      : typeof window !== "undefined" && typeof window.location?.href === "string"
        ? window.location.href
        : "";

  if (!raw || raw === "." || raw === "./" || /^\.\/(?:index\.html)?(?:[?#].*)?$/i.test(raw)) {
    return "./wiki/";
  }

  if (/^\.\/wiki(?:\/(?:index\.html)?)?(?:[?#].*)?$/i.test(raw)) {
    return "./wiki/";
  }

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      let pathname = parsed.pathname.replace(/\/[^/]+\.html$/i, "");
      pathname = pathname.replace(/\/+$/, "");
      if (/\/wiki$/i.test(pathname)) {
        return `${parsed.origin}${pathname}/`;
      }
      const wikiPath = pathname ? `${pathname}/wiki/` : "/wiki/";
      return `${parsed.origin}${wikiPath}`;
    } catch {
      // Fallback to string normalization below if malformed URL is passed.
    }
  }

  const withoutHashQuery = raw.split(/[?#]/, 1)[0];
  let cleanPath = withoutHashQuery.replace(/\/[^/]+\.html$/i, "").replace(/\/+$/, "");
  if (cleanPath === "." || cleanPath === "") {
    return raw.startsWith("/") ? "/wiki/" : "./wiki/";
  }
  if (/\/wiki$/i.test(cleanPath) || cleanPath.toLowerCase() === "wiki") {
    return `${cleanPath}/`;
  }
  return `${cleanPath}/wiki/`;
}

/**
 * Builds a Wiki deep-link URL cleanly across:
 * - relative local Vite dev (`./wiki/#...`)
 * - root domain or subpath deployments (`https://pixtel.pages.dev/wiki/#...` or `https://pixtel.gitlab.io/pixtel/wiki/#...`)
 * - direct `/wiki/` contexts without duplicating `/wiki/wiki/`
 */
export function buildWikiUrl(route?: string, baseHref?: string): string {
  const prefix = resolveBaseWikiPrefix(baseHref);
  const cleanRoute = normalizeWikiRoute(route);
  return cleanRoute ? `${prefix}#${cleanRoute}` : prefix;
}

/**
 * Builds a link back to the main game shell from either `/wiki/` or root contexts.
 */
export function buildGameRootUrl(baseHref?: string): string {
  const prefix = resolveBaseWikiPrefix(baseHref);
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(prefix)) {
    return prefix.replace(/\/wiki\/$/i, "/");
  }
  if (prefix.startsWith("./")) {
    const inWikiContext =
      baseHref !== undefined
        ? /(?:^|\/)wiki(?:\/|$)/i.test(baseHref.split(/[?#]/, 1)[0])
        : typeof window !== "undefined" &&
          /(?:^|\/)wiki(?:\/|$)/i.test(window.location?.pathname ?? "");
    return inWikiContext ? "../" : "./";
  }
  return prefix.replace(/\/wiki\/$/i, "/") || "/";
}

/**
 * Resolves a static asset under `public/data/` (such as `wiki-changelog.json` or `wiki-catalog.json`)
 * cleanly from both root (`./data/...`) and `/wiki/` (`../data/...` or `/PixTel/data/...`).
 */
export function resolveWikiDataAssetUrl(fileName: string, baseHref?: string): string {
  const cleanFile = fileName.replace(/^\/+/, "");
  const raw =
    baseHref !== undefined
      ? baseHref.trim()
      : typeof window !== "undefined" && typeof window.location?.href === "string"
        ? window.location.href
        : "";

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    const gameRoot = buildGameRootUrl(raw);
    return `${gameRoot}data/${cleanFile}`;
  }

  const pathOnly = raw.split(/[?#]/, 1)[0];
  if (/(?:^|\/)wiki(?:\/|$)/i.test(pathOnly)) {
    if (pathOnly.startsWith("/") && !pathOnly.startsWith("/wiki")) {
      const baseDir = pathOnly.replace(/\/wiki(?:\/.*)?$/i, "");
      return `${baseDir}/data/${cleanFile}`;
    }
    return `../data/${cleanFile}`;
  }

  return `./data/${cleanFile}`;
}

export function buildWikiItemUrl(itemId: string, baseHref?: string): string {
  return buildWikiUrl(`item/${itemId}`, baseHref);
}

export function buildWikiEnemyUrl(enemyId: string, baseHref?: string): string {
  return buildWikiUrl(`enemy/${enemyId}`, baseHref);
}

export function buildWikiMapUrl(mapId: string, baseHref?: string): string {
  return buildWikiUrl(`map/${mapId}`, baseHref);
}

export function buildWikiGuideUrl(slug: string, baseHref?: string): string {
  return buildWikiUrl(`guide/${slug}`, baseHref);
}

function upsertHeadMetaTag(
  doc: Document,
  selector: string,
  tagName: "meta" | "link",
  attrs: Record<string, string>
): void {
  const head = doc.head;
  if (!head) return;

  let el = typeof doc.querySelector === "function" ? doc.querySelector(selector) : null;
  if (!el && typeof doc.createElement === "function") {
    el = doc.createElement(tagName);
    if (typeof head.appendChild === "function") {
      head.appendChild(el);
    }
  }
  if (!el || typeof el.setAttribute !== "function") return;
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, value);
  }
}

/**
 * Updates `document.title`, meta description, OpenGraph, Twitter, and canonical tags safely.
 * No-ops gracefully in non-DOM/SSR test environments while returning the computed metadata.
 */
export function applyWikiSeoMeta(
  title: string,
  description: string,
  route?: string,
  baseHref?: string
): WikiSeoMetaResult {
  const normalizedTitle = title.trim() || DEFAULT_WIKI_TITLE;
  const normalizedDescription = description.trim() || DEFAULT_WIKI_DESCRIPTION;
  const cleanRoute = normalizeWikiRoute(route);
  const url = buildWikiUrl(cleanRoute, baseHref);
  const canonicalUrl = /^[a-z][a-z0-9+.-]*:\/\//i.test(url)
    ? url
    : buildWikiUrl(cleanRoute, DEFAULT_PRODUCTION_SITE_URL);

  if (typeof document !== "undefined" && document) {
    document.title = normalizedTitle;
    upsertHeadMetaTag(document, 'meta[name="description"]', "meta", {
      name: "description",
      content: normalizedDescription,
    });
    upsertHeadMetaTag(document, 'meta[property="og:type"]', "meta", {
      property: "og:type",
      content: "website",
    });
    upsertHeadMetaTag(document, 'meta[property="og:site_name"]', "meta", {
      property: "og:site_name",
      content: "PIXTEL Wiki",
    });
    upsertHeadMetaTag(document, 'meta[property="og:title"]', "meta", {
      property: "og:title",
      content: normalizedTitle,
    });
    upsertHeadMetaTag(document, 'meta[property="og:description"]', "meta", {
      property: "og:description",
      content: normalizedDescription,
    });
    upsertHeadMetaTag(document, 'meta[property="og:url"]', "meta", {
      property: "og:url",
      content: canonicalUrl,
    });
    upsertHeadMetaTag(document, 'meta[name="twitter:card"]', "meta", {
      name: "twitter:card",
      content: "summary",
    });
    upsertHeadMetaTag(document, 'meta[name="twitter:title"]', "meta", {
      name: "twitter:title",
      content: normalizedTitle,
    });
    upsertHeadMetaTag(document, 'meta[name="twitter:description"]', "meta", {
      name: "twitter:description",
      content: normalizedDescription,
    });
    upsertHeadMetaTag(document, 'link[rel="canonical"]', "link", {
      rel: "canonical",
      href: canonicalUrl,
    });
  }

  return {
    title: normalizedTitle,
    description: normalizedDescription,
    route: cleanRoute,
    url,
    canonicalUrl,
  };
}
