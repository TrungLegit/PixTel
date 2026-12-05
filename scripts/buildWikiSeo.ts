import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { MAP_CATALOG } from "../src/data/maps";
import type {
  WikiChangelogBullet,
  WikiChangelogEntry,
  WikiChangelogPayload,
  WikiChangelogVersionSummary,
} from "../src/wiki/livePages";

export type {
  WikiChangelogBullet,
  WikiChangelogEntry,
  WikiChangelogPayload,
  WikiChangelogVersionSummary,
};

export const DEFAULT_SITE_BASE_URL = "https://pixtel.pages.dev";

export interface SitemapUrlEntry {
  loc: string;
  lastmod?: string;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: string;
}

const WIKI_SECTION_SITEMAP_SPECS: ReadonlyArray<{
  route: string;
  changefreq: SitemapUrlEntry["changefreq"];
  priority: string;
}> = [
  { route: "home", changefreq: "daily", priority: "0.9" },
  { route: "items", changefreq: "weekly", priority: "0.8" },
  { route: "enemies", changefreq: "weekly", priority: "0.8" },
  { route: "maps", changefreq: "weekly", priority: "0.8" },
  { route: "classes", changefreq: "monthly", priority: "0.8" },
  { route: "elements", changefreq: "monthly", priority: "0.8" },
  { route: "forge", changefreq: "monthly", priority: "0.7" },
  { route: "quests", changefreq: "monthly", priority: "0.7" },
  { route: "lore", changefreq: "monthly", priority: "0.7" },
  { route: "guides", changefreq: "weekly", priority: "0.8" },
  { route: "codes", changefreq: "daily", priority: "0.8" },
  { route: "events", changefreq: "daily", priority: "0.8" },
  { route: "leaderboard", changefreq: "daily", priority: "0.8" },
  { route: "changelog", changefreq: "daily", priority: "0.7" },
];

const WIKI_GUIDE_SLUGS = [
  "first-7-days",
  "combat-and-counterplay",
  "class-builds",
  "trade-guild-chat",
  "faq",
  "community-rules",
] as const;

function slugifyAscii(input: string): string {
  const normalized = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "entry";
}

function parseTimestampMeta(rawTimestamp: string): {
  date: string;
  time: string | null;
  timezone: string;
} {
  const clean = rawTimestamp.trim();
  const dateMatch = clean.match(/^(\d{4}-\d{2}-\d{2})/);
  const date = dateMatch ? dateMatch[1] : "1970-01-01";
  const timeMatch = clean.match(/\b(\d{2}:\d{2})\b/);
  const time = timeMatch ? timeMatch[1] : null;
  let timezone = "UTC+7";
  if (/\bUTC\+7\b/i.test(clean)) {
    timezone = "UTC+7";
  } else if (/\bUTC\b/i.test(clean)) {
    timezone = "UTC";
  }
  return { date, time, timezone };
}

function extractVersionMeta(stage: string, title: string): {
  version: string;
  versionGroup: string;
} {
  const combined = `${stage} ${title}`;
  const fullMatch = combined.match(/\bPIXTEL\s+v(\d+\.\d+(?:\.\d+)?\+?)/i);
  if (fullMatch) {
    const token = fullMatch[1];
    const majorMinor = token.match(/^(\d+\.\d+)/)?.[1] ?? token;
    return {
      version: `PIXTEL v${token}`,
      versionGroup: `v${majorMinor}`,
    };
  }
  const looseMatch = combined.match(/\bv(\d+\.\d+(?:\.\d+)?\+?)/i);
  if (looseMatch) {
    const token = looseMatch[1];
    const majorMinor = token.match(/^(\d+\.\d+)/)?.[1] ?? token;
    return {
      version: `PIXTEL v${token}`,
      versionGroup: `v${majorMinor}`,
    };
  }
  if (/\bCI\b|Cloudflare Pages|GitLab|GitHub Pages|Hạ tầng/i.test(combined)) {
    return { version: "CI / Hạ tầng", versionGroup: "CI" };
  }
  return { version: "Khác", versionGroup: "Khác" };
}

function extractFilePaths(rawFilesText: string): string[] {
  const backticked = [...rawFilesText.matchAll(/`([^`]+)`/g)]
    .map((m) => m[1].trim())
    .filter(Boolean);
  if (backticked.length > 0) {
    return Array.from(new Set(backticked));
  }
  return [];
}

function stripOuterMarkdownNoise(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

function parseSingleChangelogEntry(
  header: { rawTimestamp: string; author: string; title: string },
  bodyLines: string[],
  usedIds: Map<string, number>
): WikiChangelogEntry {
  const { date, time, timezone } = parseTimestampMeta(header.rawTimestamp);
  let commitOrBranch = "";
  const commitNotes: string[] = [];
  let stage = "";
  const highlights: string[] = [];
  const bullets: WikiChangelogBullet[] = [];
  let filesText = "";
  let verified = "";
  let handoff = "";
  let nextSteps = "";

  type SectionKey =
    | "commit"
    | "stage"
    | "done"
    | "files"
    | "verified"
    | "handoff"
    | "next"
    | null;
  let activeSection: SectionKey = null;

  for (const rawLine of bodyLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const topMetaMatch = rawLine.match(/^-\s+\*\*([^*]+?):\*\*\s*(.*)$/);
    if (topMetaMatch) {
      const label = topMetaMatch[1].trim().toLowerCase();
      const rest = topMetaMatch[2].trim();

      if (label.startsWith("commit")) {
        activeSection = "commit";
        commitOrBranch = rest;
      } else if (label.startsWith("giai đoạn") || label.includes("version")) {
        activeSection = "stage";
        stage = rest;
      } else if (label.startsWith("đã làm")) {
        activeSection = "done";
        if (rest) {
          const clean = stripOuterMarkdownNoise(rest);
          highlights.push(clean);
          bullets.push({ text: clean, depth: 0 });
        }
      } else if (label.startsWith("file chính")) {
        activeSection = "files";
        filesText = rest;
      } else if (label.startsWith("kiểm tra")) {
        activeSection = "verified";
        verified = rest;
      } else if (label.startsWith("lưu ý") || label.includes("handoff")) {
        activeSection = "handoff";
        handoff = rest;
      } else if (label.startsWith("gợi ý")) {
        activeSection = "next";
        nextSteps = rest;
      } else {
        activeSection = null;
      }
      continue;
    }

    const nestedBulletMatch = rawLine.match(/^(\s+)-\s+(.*)$/);
    if (nestedBulletMatch) {
      const indentLen = nestedBulletMatch[1].length;
      const content = stripOuterMarkdownNoise(nestedBulletMatch[2]);
      if (!content) continue;

      if (activeSection === "commit") {
        commitNotes.push(content);
      } else if (activeSection === "verified") {
        verified = verified ? `${verified}; ${content}` : content;
      } else if (activeSection === "handoff") {
        handoff = handoff ? `${handoff} ${content}` : content;
      } else if (activeSection === "next") {
        nextSteps = nextSteps ? `${nextSteps} ${content}` : content;
      } else if (activeSection === "files") {
        filesText = filesText ? `${filesText} ${content}` : content;
      } else if (activeSection === "stage") {
        stage = stage ? `${stage} ${content}` : content;
      } else if (activeSection === "done" || activeSection === null) {
        const depth = Math.max(0, Math.min(2, Math.floor((indentLen - 2) / 2)));
        highlights.push(content);
        bullets.push({ text: content, depth });
      }
      continue;
    }

    const continuationText = stripOuterMarkdownNoise(trimmed);
    if (!continuationText) continue;
    if (activeSection === "done") {
      highlights.push(continuationText);
      bullets.push({ text: continuationText, depth: 0 });
    } else if (activeSection === "verified") {
      verified = verified ? `${verified} ${continuationText}` : continuationText;
    } else if (activeSection === "handoff") {
      handoff = handoff ? `${handoff} ${continuationText}` : continuationText;
    } else if (activeSection === "next") {
      nextSteps = nextSteps ? `${nextSteps} ${continuationText}` : continuationText;
    } else if (activeSection === "files") {
      filesText = filesText ? `${filesText} ${continuationText}` : continuationText;
    }
  }

  const { version, versionGroup } = extractVersionMeta(stage, header.title);
  const baseId = `${date}-${slugifyAscii(header.title).slice(0, 44)}`;
  const count = (usedIds.get(baseId) ?? 0) + 1;
  usedIds.set(baseId, count);
  const id = count === 1 ? baseId : `${baseId}-${count}`;

  return {
    id,
    rawTimestamp: header.rawTimestamp.trim(),
    date,
    time,
    timezone,
    author: header.author.trim(),
    title: header.title.trim(),
    commitOrBranch,
    commitNotes,
    stage,
    version,
    versionGroup,
    highlights,
    bullets,
    files: extractFilePaths(filesText),
    filesText,
    verified,
    handoff,
    nextSteps,
  };
}

/**
 * Parses `## Nhật Ký Cập Nhật` from `DEV_LOG.md` into deterministic structured JSON.
 */
export function parseDevLogChangelog(markdown: string): WikiChangelogPayload {
  const normalized = markdown.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const sectionMatch = normalized.match(/^##\s+Nhật Ký Cập Nhật[^\n]*\n([\s\S]*)$/m);
  const sectionBody = sectionMatch ? sectionMatch[1] : normalized;
  const nextTopHeadingIdx = sectionBody.search(/^##\s+/m);
  const changelogSection =
    nextTopHeadingIdx >= 0 ? sectionBody.slice(0, nextTopHeadingIdx) : sectionBody;

  const lines = changelogSection.split("\n");
  const entryHeaderPattern = /^###\s+\[([^\]]+)\]\s+[—–-]\s+(.+?)\s+[—–-]\s+(.+?)\s*$/;

  interface RawEntryBlock {
    rawTimestamp: string;
    author: string;
    title: string;
    bodyLines: string[];
  }

  const blocks: RawEntryBlock[] = [];
  let current: RawEntryBlock | null = null;

  for (const line of lines) {
    const match = line.match(entryHeaderPattern);
    if (match) {
      if (current) blocks.push(current);
      current = {
        rawTimestamp: match[1],
        author: match[2],
        title: match[3],
        bodyLines: [],
      };
      continue;
    }
    if (current) {
      current.bodyLines.push(line);
    }
  }
  if (current) blocks.push(current);

  const usedIds = new Map<string, number>();
  const entries = blocks
    .filter((b) => !/YYYY-MM-DD/i.test(b.rawTimestamp))
    .map((b) => parseSingleChangelogEntry(b, b.bodyLines, usedIds));

  const versionMap = new Map<string, { count: number; latestDate: string }>();
  for (const entry of entries) {
    const prev = versionMap.get(entry.versionGroup);
    if (!prev) {
      versionMap.set(entry.versionGroup, { count: 1, latestDate: entry.date });
    } else {
      prev.count += 1;
      if (entry.date > prev.latestDate) prev.latestDate = entry.date;
    }
  }

  const versions: WikiChangelogVersionSummary[] = Array.from(versionMap.entries()).map(
    ([versionGroup, info]) => ({
      versionGroup,
      count: info.count,
      latestDate: info.latestDate,
    })
  );

  const latestDate = entries[0]?.date ?? "2026-12-04";
  const latestVersion = entries[0]?.version ?? "PIXTEL";

  return {
    schemaVersion: 1,
    sourceFile: "DEV_LOG.md",
    latestDate,
    latestVersion,
    totalEntries: entries.length,
    versions,
    entries,
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Builds deterministic `sitemap.xml` covering the root game, `/wiki/`,
 * core wiki sections, player guides, and public map pages.
 */
export function buildSitemapXml(options: {
  siteBaseUrl?: string;
  lastmod?: string;
} = {}): string {
  const siteBase = (options.siteBaseUrl ?? DEFAULT_SITE_BASE_URL).replace(/\/+$/, "");
  const lastmod = options.lastmod && /^\d{4}-\d{2}-\d{2}$/.test(options.lastmod)
    ? options.lastmod
    : "2026-12-04";

  const urls: SitemapUrlEntry[] = [
    {
      loc: `${siteBase}/`,
      lastmod,
      changefreq: "weekly",
      priority: "1.0",
    },
    {
      loc: `${siteBase}/wiki/`,
      lastmod,
      changefreq: "daily",
      priority: "0.9",
    },
  ];

  for (const section of WIKI_SECTION_SITEMAP_SPECS) {
    urls.push({
      loc: `${siteBase}/wiki/#${section.route}`,
      lastmod,
      changefreq: section.changefreq,
      priority: section.priority,
    });
  }

  for (const slug of WIKI_GUIDE_SLUGS) {
    urls.push({
      loc: `${siteBase}/wiki/#guide/${slug}`,
      lastmod,
      changefreq: "monthly",
      priority: "0.7",
    });
  }

  for (const mapId of Object.keys(MAP_CATALOG).sort()) {
    urls.push({
      loc: `${siteBase}/wiki/#map/${mapId}`,
      lastmod,
      changefreq: "monthly",
      priority: "0.7",
    });
  }

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];

  for (const entry of urls) {
    lines.push("  <url>");
    lines.push(`    <loc>${escapeXml(entry.loc)}</loc>`);
    if (entry.lastmod) lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
    if (entry.changefreq) lines.push(`    <changefreq>${entry.changefreq}</changefreq>`);
    if (entry.priority) lines.push(`    <priority>${entry.priority}</priority>`);
    lines.push("  </url>");
  }

  lines.push("</urlset>");
  return `${lines.join("\n")}\n`;
}

/**
 * Builds `public/robots.txt` pointing crawlers to the production sitemap.
 */
export function buildRobotsTxt(siteBaseUrl = DEFAULT_SITE_BASE_URL): string {
  const siteBase = siteBaseUrl.replace(/\/+$/, "");
  return [
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${siteBase}/sitemap.xml`,
    "",
  ].join("\n");
}

export async function buildWikiSeoArtifacts(cwd = process.cwd()): Promise<{
  changelogPath: string;
  sitemapPath: string;
  robotsPath: string;
  changelog: WikiChangelogPayload;
  sitemapUrlCount: number;
}> {
  const devLogPath = join(cwd, "DEV_LOG.md");
  const devLogRaw = await readFile(devLogPath, "utf8");
  const changelog = parseDevLogChangelog(devLogRaw);

  if (changelog.totalEntries === 0) {
    throw new Error("DEV_LOG.md parsed 0 changelog entries; aborting SEO build.");
  }

  const sitemapXml = buildSitemapXml({
    siteBaseUrl: DEFAULT_SITE_BASE_URL,
    lastmod: changelog.latestDate,
  });
  const robotsTxt = buildRobotsTxt(DEFAULT_SITE_BASE_URL);

  const publicDir = join(cwd, "public");
  const dataDir = join(publicDir, "data");
  await mkdir(dataDir, { recursive: true });

  const changelogPath = join(dataDir, "wiki-changelog.json");
  const sitemapPath = join(publicDir, "sitemap.xml");
  const robotsPath = join(publicDir, "robots.txt");

  await writeFile(changelogPath, `${JSON.stringify(changelog, null, 2)}\n`, "utf8");
  await writeFile(sitemapPath, sitemapXml, "utf8");
  await writeFile(robotsPath, robotsTxt, "utf8");

  const sitemapUrlCount = (sitemapXml.match(/<url>/g) ?? []).length;
  return {
    changelogPath,
    sitemapPath,
    robotsPath,
    changelog,
    sitemapUrlCount,
  };
}

const entryArg = typeof process !== "undefined" && Array.isArray(process.argv) ? process.argv[1] ?? "" : "";
if (/buildWikiSeo\.(ts|mts|js|mjs)$/.test(entryArg.replace(/\\/g, "/"))) {
  buildWikiSeoArtifacts()
    .then((res) => {
      console.log(
        `Built Wiki SEO & Changelog (${res.changelog.totalEntries} entries, ${res.changelog.versions.length} version groups, ${res.sitemapUrlCount} sitemap URLs) -> ${res.changelogPath}, ${res.sitemapPath}, ${res.robotsPath}`
      );
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
