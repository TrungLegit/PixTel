import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_SITE_BASE_URL,
  buildRobotsTxt,
  buildSitemapXml,
  parseDevLogChangelog,
} from "../scripts/buildWikiSeo";
import { MAP_CATALOG } from "../src/data/maps";
import {
  filterChangelogEntries,
  formatEventCountdown,
  isLiveWikiPage,
  loadLiveWikiPage,
  mountLiveWikiPage,
  type FetchLike,
  type FetchResponseLike,
  type WikiChangelogPayload,
} from "../src/wiki/livePages";
import {
  applyWikiSeoMeta,
  buildGameRootUrl,
  buildWikiEnemyUrl,
  buildWikiGuideUrl,
  buildWikiItemUrl,
  buildWikiMapUrl,
  buildWikiUrl,
  normalizeWikiRoute,
  resolveWikiDataAssetUrl,
} from "../src/wiki/wikiLinks";

interface MockElement {
  tagName: string;
  attrs: Record<string, string>;
  textContent: string;
  innerHTML: string;
  value: string;
  listeners: Map<string, Array<() => void>>;
  children: MockElement[];
  classSet: Set<string>;
  classList: {
    toggle(name: string, force?: boolean): boolean;
    contains(name: string): boolean;
  };
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  appendChild(child: MockElement): MockElement;
  addEventListener(event: string, fn: () => void): void;
  dispatch(event: string): void;
  querySelector(selector: string): MockElement | null;
  querySelectorAll(selector: string): MockElement[];
}

function createMockElement(tagName: string): MockElement {
  const el: MockElement = {
    tagName: tagName.toUpperCase(),
    attrs: {},
    textContent: "",
    innerHTML: "",
    value: "",
    listeners: new Map(),
    children: [],
    classSet: new Set(),
    classList: {
      toggle(name: string, force?: boolean) {
        const shouldAdd = force === undefined ? !el.classSet.has(name) : Boolean(force);
        if (shouldAdd) el.classSet.add(name);
        else el.classSet.delete(name);
        return shouldAdd;
      },
      contains(name: string) {
        return el.classSet.has(name);
      },
    },
    setAttribute(name: string, value: string) {
      el.attrs[name] = value;
    },
    getAttribute(name: string) {
      return Object.prototype.hasOwnProperty.call(el.attrs, name) ? el.attrs[name] : null;
    },
    appendChild(child: MockElement) {
      el.children.push(child);
      return child;
    },
    addEventListener(event: string, fn: () => void) {
      const list = el.listeners.get(event) ?? [];
      list.push(fn);
      el.listeners.set(event, list);
    },
    dispatch(event: string) {
      for (const fn of el.listeners.get(event) ?? []) {
        fn();
      }
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
  };
  return el;
}

function createMockDocument() {
  const head = createMockElement("head");
  const matchTagAttr = (el: MockElement, selector: string): boolean => {
    const metaMatch = selector.match(/^(meta|link)\[([a-z-]+)="([^"]+)"\]$/i);
    if (!metaMatch) return false;
    const [, tag, attr, val] = metaMatch;
    return el.tagName === tag.toUpperCase() && el.attrs[attr] === val;
  };

  return {
    title: "",
    head,
    createElement(tagName: string) {
      return createMockElement(tagName);
    },
    querySelector(selector: string) {
      return head.children.find((child) => matchTagAttr(child, selector)) ?? null;
    },
  };
}

function jsonResponse(status: number, body: unknown): FetchResponseLike {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
  };
}

function testDevLogParserAndGeneratedSeoArtifacts(results: string[]): void {
  const root = process.cwd();
  const devLogPath = path.join(root, "DEV_LOG.md");
  const changelogJsonPath = path.join(root, "public", "data", "wiki-changelog.json");
  const sitemapPath = path.join(root, "public", "sitemap.xml");
  const robotsPath = path.join(root, "public", "robots.txt");

  assert.equal(fs.existsSync(devLogPath), true, "DEV_LOG.md must exist");
  assert.equal(fs.existsSync(changelogJsonPath), true, "public/data/wiki-changelog.json must exist");
  assert.equal(fs.existsSync(sitemapPath), true, "public/sitemap.xml must exist");
  assert.equal(fs.existsSync(robotsPath), true, "public/robots.txt must exist");

  const devLogRaw = fs.readFileSync(devLogPath, "utf8");
  const parsedA = parseDevLogChangelog(devLogRaw);
  const parsedB = parseDevLogChangelog(devLogRaw.replace(/\n/g, "\r\n"));
  assert.equal(
    JSON.stringify(parsedA),
    JSON.stringify(parsedB),
    "parseDevLogChangelog must be deterministic across LF and CRLF"
  );
  assert.ok(parsedA.totalEntries >= 70, `Expected >= 70 DEV_LOG entries, got ${parsedA.totalEntries}`);
  assert.equal(parsedA.entries.length, parsedA.totalEntries);
  assert.ok(
    !parsedA.entries.some((e) => e.rawTimestamp.includes("YYYY-MM-DD")),
    "Template placeholder must never appear in parsed entries"
  );
  assert.ok(
    parsedA.entries.every((e) => e.highlights.length > 0 && e.verified.length > 0),
    "Every parsed DEV_LOG entry must capture highlights and verified notes (including nested bullets)"
  );

  // Verify generated JSON matches DEV_LOG.md deterministically
  const diskChangelogRaw = fs.readFileSync(changelogJsonPath, "utf8");
  const diskChangelog = JSON.parse(diskChangelogRaw) as WikiChangelogPayload;
  assert.equal(diskChangelog.schemaVersion, 1);
  assert.deepEqual(
    diskChangelog,
    parsedA,
    "public/data/wiki-changelog.json must match parseDevLogChangelog(DEV_LOG.md) without drift"
  );

  // Verify synthetic multi-format edge cases (no blank lines, UTC/UTC+7/date-only, nested Done + Verified)
  const syntheticLog = `# Log
## Template Chuẩn
### [YYYY-MM-DD HH:mm] — <Author> — <Title>
- **Giai đoạn / Version:** template
## Nhật Ký Cập Nhật (Newest First)
### [2026-12-05 09:00 UTC+7] — Tester — First Update
- **Commit / Branch:** \`main\`
- **Giai đoạn / Version:** \`PIXTEL v3.9\` — Live Wiki
- **Đã làm (Done):**
  - Item A
    - Nested B
- **File chính đã sửa / thêm:** \`src/wiki/livePages.ts\`, \`public/sitemap.xml\`
- **Kiểm tra (Verified):**
  - \`npm run typecheck\`: PASS
### [2026-11-25] — Legacy — Compact Header Without Blank Line
- **Giai đoạn / Version:** \`PIXTEL v2.0\`
- **Đã làm (Done):** Inline description here
- **File chính đã sửa / thêm:** \`index.html\`
- **Kiểm tra (Verified):** Build ok
`;
  const synthetic = parseDevLogChangelog(syntheticLog);
  assert.equal(synthetic.totalEntries, 2);
  assert.equal(synthetic.entries[0].versionGroup, "v3.9");
  assert.equal(synthetic.entries[0].timezone, "UTC+7");
  assert.equal(synthetic.entries[0].highlights.length, 2);
  assert.equal(synthetic.entries[0].bullets[1].depth, 1);
  assert.ok(synthetic.entries[0].verified.includes("npm run typecheck"));
  assert.deepEqual(synthetic.entries[0].files, ["src/wiki/livePages.ts", "public/sitemap.xml"]);
  assert.equal(synthetic.entries[1].date, "2026-11-25");
  assert.equal(synthetic.entries[1].time, null);
  assert.deepEqual(synthetic.entries[1].highlights, ["Inline description here"]);

  // Verify sitemap.xml validity and completeness
  const sitemapXml = fs.readFileSync(sitemapPath, "utf8");
  assert.equal(
    sitemapXml,
    buildSitemapXml({ siteBaseUrl: DEFAULT_SITE_BASE_URL, lastmod: diskChangelog.latestDate }),
    "public/sitemap.xml must match buildSitemapXml output"
  );
  assert.ok(sitemapXml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(sitemapXml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.ok(sitemapXml.includes("</urlset>"));
  assert.ok(sitemapXml.includes("<loc>https://pixtel.pages.dev/</loc>"));
  assert.ok(sitemapXml.includes("<loc>https://pixtel.pages.dev/wiki/</loc>"));
  for (const section of [
    "items",
    "enemies",
    "maps",
    "classes",
    "elements",
    "forge",
    "quests",
    "lore",
    "guides",
    "codes",
    "events",
    "leaderboard",
    "changelog",
  ]) {
    assert.ok(
      sitemapXml.includes(`<loc>https://pixtel.pages.dev/wiki/#${section}</loc>`),
      `sitemap.xml must include #${section}`
    );
  }
  for (const mapId of Object.keys(MAP_CATALOG)) {
    assert.ok(
      sitemapXml.includes(`<loc>https://pixtel.pages.dev/wiki/#map/${mapId}</loc>`),
      `sitemap.xml must include map/${mapId}`
    );
  }
  assert.ok(!sitemapXml.includes("boss_the_eraser"), "sitemap.xml must not spoil boss_the_eraser");

  // Verify robots.txt
  const robotsTxt = fs.readFileSync(robotsPath, "utf8");
  assert.equal(robotsTxt, buildRobotsTxt(DEFAULT_SITE_BASE_URL));
  assert.ok(robotsTxt.includes("User-agent: *"));
  assert.ok(robotsTxt.includes("Allow: /"));
  assert.ok(robotsTxt.includes("Sitemap: https://pixtel.pages.dev/sitemap.xml"));

  results.push(
    `PASS · Phase 6.5/6.6 SEO Artifacts (${parsedA.totalEntries} changelog entries, sitemap.xml + robots.txt valid)`
  );
}

function testWikiLinksAndSeoMeta(results: string[]): void {
  // Route normalization
  assert.equal(normalizeWikiRoute("#item/wpn_starter"), "item/wpn_starter");
  assert.equal(normalizeWikiRoute("/codes/"), "codes");
  assert.equal(normalizeWikiRoute("  "), "");
  assert.equal(normalizeWikiRoute("item/a b"), "item/a%20b");

  // Local Vite dev & relative root (pass "" explicitly so global mock window in aggregated suites doesn't override)
  assert.equal(buildWikiUrl("codes", ""), "./wiki/#codes");
  assert.equal(buildWikiUrl("", "./"), "./wiki/");
  assert.equal(buildWikiUrl("item/wpn_starter", "./"), "./wiki/#item/wpn_starter");
  const runtimeWindowHref = (globalThis as { window?: { location?: { href?: string } } }).window?.location?.href;
  assert.equal(
    buildWikiUrl("codes"),
    runtimeWindowHref ? buildWikiUrl("codes", runtimeWindowHref) : "./wiki/#codes"
  );
  assert.equal(
    buildWikiUrl("codes", "http://127.0.0.1:5173/?demo=v31"),
    "http://127.0.0.1:5173/wiki/#codes"
  );

  // Root hosting (Cloudflare Pages) & subpath hosting (GitLab Pages backup)
  assert.equal(
    buildWikiUrl("map/ice_cave", "https://pixtel.pages.dev/"),
    "https://pixtel.pages.dev/wiki/#map/ice_cave"
  );
  assert.equal(
    buildWikiUrl("map/ice_cave", "https://pixtel.gitlab.io/pixtel/"),
    "https://pixtel.gitlab.io/pixtel/wiki/#map/ice_cave"
  );
  assert.equal(
    buildWikiUrl("map/ice_cave", "https://pixtel.gitlab.io/pixtel"),
    "https://pixtel.gitlab.io/pixtel/wiki/#map/ice_cave"
  );
  assert.equal(
    buildWikiUrl("events", "https://pixtel.pages.dev/index.html?room=XYZ"),
    "https://pixtel.pages.dev/wiki/#events"
  );

  // Direct /wiki/ contexts must NOT produce /wiki/wiki/
  assert.equal(buildWikiUrl("leaderboard", "./wiki/"), "./wiki/#leaderboard");
  assert.equal(buildWikiUrl("leaderboard", "./wiki/#codes"), "./wiki/#leaderboard");
  assert.equal(buildWikiUrl("guides", "/wiki/"), "/wiki/#guides");
  assert.equal(buildWikiUrl("guides", "/pixtel/wiki"), "/pixtel/wiki/#guides");
  assert.equal(
    buildWikiUrl("item/wpn_starter", "https://pixtel.pages.dev/wiki/#items"),
    "https://pixtel.pages.dev/wiki/#item/wpn_starter"
  );
  assert.equal(
    buildWikiUrl("events", "http://127.0.0.1:5173/wiki/index.html#home"),
    "http://127.0.0.1:5173/wiki/#events"
  );

  // Typed helper builders & data asset resolution
  assert.equal(buildWikiItemUrl("wpn_starter", "./"), "./wiki/#item/wpn_starter");
  assert.equal(buildWikiEnemyUrl("null_slime", "./"), "./wiki/#enemy/null_slime");
  assert.equal(buildWikiMapUrl("meadow", "./"), "./wiki/#map/meadow");
  assert.equal(buildWikiGuideUrl("first-7-days", "./"), "./wiki/#guide/first-7-days");
  assert.equal(buildGameRootUrl("./wiki/"), "../");
  assert.equal(buildGameRootUrl("./"), "./");
  assert.equal(
    buildGameRootUrl("https://pixtel.pages.dev/wiki/#codes"),
    "https://pixtel.pages.dev/"
  );
  assert.equal(
    buildGameRootUrl("https://pixtel.gitlab.io/pixtel/wiki/#codes"),
    "https://pixtel.gitlab.io/pixtel/"
  );
  assert.equal(
    resolveWikiDataAssetUrl("wiki-changelog.json", "./"),
    "./data/wiki-changelog.json"
  );
  assert.equal(
    resolveWikiDataAssetUrl("wiki-changelog.json", "./wiki/#changelog"),
    "../data/wiki-changelog.json"
  );
  assert.equal(
    resolveWikiDataAssetUrl("wiki-changelog.json", "/pixtel/wiki/#changelog"),
    "/pixtel/data/wiki-changelog.json"
  );
  assert.equal(
    resolveWikiDataAssetUrl(
      "wiki-changelog.json",
      "https://pixtel.pages.dev/wiki/#changelog"
    ),
    "https://pixtel.pages.dev/data/wiki-changelog.json"
  );

  // applyWikiSeoMeta safely updates mock DOM head & title and handles non-DOM gracefully
  const noDomMeta = applyWikiSeoMeta(
    "Test Title",
    "Test Description",
    "codes",
    "https://pixtel.pages.dev/wiki/"
  );
  assert.equal(noDomMeta.canonicalUrl, "https://pixtel.pages.dev/wiki/#codes");

  const originalDoc = (globalThis as { document?: unknown }).document;
  const mockDoc = createMockDocument();
  (globalThis as { document?: unknown }).document = mockDoc;
  try {
    const applied = applyWikiSeoMeta(
      "Sự Kiện | PIXTEL Wiki",
      "Theo dõi sự kiện trực tuyến PIXTEL.",
      "events",
      "./wiki/"
    );
    assert.equal(mockDoc.title, "Sự Kiện | PIXTEL Wiki");
    assert.equal(applied.url, "./wiki/#events");
    assert.equal(applied.canonicalUrl, "https://pixtel.pages.dev/wiki/#events");
    assert.equal(
      mockDoc.querySelector('meta[name="description"]')?.attrs.content,
      "Theo dõi sự kiện trực tuyến PIXTEL."
    );
    assert.equal(
      mockDoc.querySelector('meta[property="og:title"]')?.attrs.content,
      "Sự Kiện | PIXTEL Wiki"
    );
    assert.equal(
      mockDoc.querySelector('meta[property="og:url"]')?.attrs.content,
      "https://pixtel.pages.dev/wiki/#events"
    );
    assert.equal(
      mockDoc.querySelector('link[rel="canonical"]')?.attrs.href,
      "https://pixtel.pages.dev/wiki/#events"
    );

    // Updating a second time updates existing tags rather than duplicating them
    applyWikiSeoMeta("Bảng Xếp Hạng", "Top Bang Hội", "leaderboard", "./wiki/");
    const descTags = mockDoc.head.children.filter(
      (c) => c.tagName === "META" && c.attrs.name === "description"
    );
    assert.equal(descTags.length, 1);
    assert.equal(descTags[0].attrs.content, "Top Bang Hội");
  } finally {
    (globalThis as { document?: unknown }).document = originalDoc;
  }

  results.push("PASS · Phase 6.6 Wiki Deep-Links (Vite / Cloudflare Pages / GitLab Pages / /wiki/) & SEO Meta Tags");
}

async function testLivePagesWithMockedFetchAndOfflineFallback(results: string[]): Promise<void> {
  assert.equal(isLiveWikiPage("codes"), true);
  assert.equal(isLiveWikiPage("#events"), true);
  assert.equal(isLiveWikiPage("items"), false);

  const root = process.cwd();
  const changelogOnDisk = JSON.parse(
    fs.readFileSync(path.join(root, "public", "data", "wiki-changelog.json"), "utf8")
  ) as WikiChangelogPayload;

  // 1. Offline / apiBase === "" mode must NEVER call fetch and must resolve cleanly
  let fetchCalledOffline = 0;
  const strictNoFetch: FetchLike = async () => {
    fetchCalledOffline++;
    throw new Error("Fetch must not be called when apiBase === ''");
  };

  const offlineCodes = await loadLiveWikiPage("codes", {
    apiBase: "",
    fetchImpl: strictNoFetch,
    wikiBaseHref: "./wiki/",
  });
  assert.equal(offlineCodes.status, "offline");
  assert.ok(offlineCodes.html.includes("Hòm Thư (Mailbox)"));
  assert.ok(offlineCodes.html.includes("HTTP 429"));
  assert.ok(offlineCodes.html.includes("./wiki/#events"));

  const offlineEvents = await loadLiveWikiPage("events", {
    apiBase: "",
    fetchImpl: strictNoFetch,
  });
  assert.equal(offlineEvents.status, "offline");
  assert.ok(offlineEvents.html.includes("Offline Preview"));

  const offlineLb = await loadLiveWikiPage("leaderboard", {
    apiBase: "",
    fetchImpl: strictNoFetch,
  });
  assert.equal(offlineLb.status, "offline");
  assert.ok(offlineLb.html.includes("offline") || offlineLb.html.includes("VITE_API_URL"));
  assert.equal(fetchCalledOffline, 0, "Empty apiBase must never trigger network calls");

  // 2. Live API-backed pages with mocked fetch (plus XSS protection)
  const nowMs = Date.parse("2026-12-04T12:00:00Z");
  const mockFetch: FetchLike = async (input) => {
    const url = String(input);
    if (url === "https://api.pixtel.test/api/giftcodes/public") {
      return jsonResponse(200, {
        codes: [
          {
            code: "OPEN<script>ALERT</script>",
            campaign: "Lễ Hội Sắc Quang",
            description: "Mã thưởng <img src=x onerror=alert(1)>",
            rewards: { gold: 500, items: [{ defId: "hp_potion", qty: 3 }] },
            minLevel: 3,
            maxTotalUses: 100,
            usedCount: 82,
            expiresAt: "2026-12-10T17:00:00Z",
          },
        ],
      });
    }
    if (url.endsWith("/data/wiki-changelog.json")) {
      return jsonResponse(200, changelogOnDisk);
    }
    if (url === "https://api.pixtel.test/api/events/active") {
      return jsonResponse(200, {
        events: [
          {
            id: "festival_2026",
            title: "Lễ Hội Sắc Quang Rực Rỡ",
            subtitle: "Săn quái & tích điểm đổi vật phẩm",
            bannerColor: "red; background:url(javascript:alert(1))",
            startsAt: "2026-12-01T00:00:00Z",
            endsAt: "2026-12-07T00:00:00Z",
            enabled: true,
            currencyId: "chroma_petals",
            currencyName: "Cánh Hoa Sắc<img src=x onerror=alert(9)>",
            serverNow: "2026-12-04T12:00:00Z",
            points: 180,
            currencyBalance: 45,
            tasks: [
              {
                id: "t1",
                title: "Diệt Slime",
                actionKind: "kill_enemies",
                targetCount: 20,
                currentCount: 15,
                rewardPoints: 50,
                rewardCurrency: 15,
                rewardGold: 200,
                canClaim: false,
                claimed: false,
              },
            ],
            milestones: [
              {
                id: "m1",
                title: "Mốc Khởi Hành",
                pointsRequired: 100,
                rewards: {
                  gold: 500,
                  currency: 20,
                  items: [{ defId: "ev_unknown<script>xss()</script>", qty: 2 }],
                },
                claimed: true,
              },
            ],
            shopItems: [
              {
                offerId: "offer1",
                itemId: "hp_potion",
                qty: 2,
                cost: 10,
                purchaseLimitPerUser: 5,
                purchasedByUser: 1,
                remainingUserQuota: 4,
                remainingGlobalStock: 50,
              },
            ],
          },
        ],
      });
    }
    if (url === "https://api.pixtel.test/api/leaderboard") {
      return jsonResponse(200, {
        updatedAt: "2026-12-04T12:00:00Z",
        players: [
          {
            rank: 1,
            userId: "u1",
            username: "QuangKhai<svg>",
            classId: "prism_knight",
            level: 28,
            score: 9450,
            metricLabel: "Lực chiến",
            serverName: "Aethel-1",
            guildTag: "PRSM",
          },
        ],
      });
    }
    if (url === "https://api.pixtel.test/api/guilds/rankings") {
      return jsonResponse(200, {
        rankings: [
          {
            rank: 1,
            guildId: "g1",
            name: "Quang Phổ Vệ Binh",
            tag: "PRSM",
            level: 7,
            xp: 12500,
            weeklyContribution: 4200,
            memberCount: 24,
            maxMembers: 32,
          },
        ],
      });
    }
    return jsonResponse(404, { error: "not_found" });
  };

  // Gift Codes live
  const liveCodes = await loadLiveWikiPage("codes", {
    apiBase: "https://api.pixtel.test/",
    fetchImpl: mockFetch,
    wikiBaseHref: "https://pixtel.pages.dev/wiki/#codes",
  });
  assert.equal(liveCodes.status, "live");
  assert.ok(!liveCodes.html.includes("<script>"), "XSS tags must be escaped");
  assert.ok(!liveCodes.html.includes("<img src=x"), "XSS attributes must be escaped");
  assert.ok(liveCodes.html.includes("Lễ Hội Sắc Quang"));
  assert.ok(liveCodes.html.includes("18 / 100"));
  assert.ok(liveCodes.html.includes("https://pixtel.pages.dev/wiki/#events"));

  // Changelog live + filtering
  const liveChangelog = await loadLiveWikiPage("changelog", {
    fetchImpl: mockFetch,
    wikiBaseHref: "https://pixtel.pages.dev/wiki/#changelog",
  });
  assert.equal(liveChangelog.status, "live");
  assert.ok(liveChangelog.html.includes("PIXTEL v3.8"));
  const v38Only = filterChangelogEntries(changelogOnDisk.entries, { versionGroup: "v3.8" });
  assert.ok(v38Only.length >= 1 && v38Only.every((e) => e.versionGroup === "v3.8"));
  const searchFiltered = filterChangelogEntries(changelogOnDisk.entries, {
    query: "Monte Carlo",
  });
  assert.ok(searchFiltered.length >= 1);

  // Events live
  const liveEvents = await loadLiveWikiPage("events", {
    apiBase: "https://api.pixtel.test",
    fetchImpl: mockFetch,
    nowProvider: () => nowMs,
    wikiBaseHref: "./wiki/",
  });
  assert.equal(liveEvents.status, "live");
  assert.ok(liveEvents.html.includes("Lễ Hội Sắc Quang Rực Rỡ"));
  assert.ok(liveEvents.html.includes("15 / 20 (75%)"));
  assert.ok(liveEvents.html.includes("Cánh Hoa Sắc"));
  assert.ok(!liveEvents.html.includes("<img src=x"), "Event currencyName XSS must be escaped");
  assert.ok(!liveEvents.html.includes("<script>"), "Milestone rewards.items[].defId XSS must be escaped");
  assert.ok(liveEvents.html.includes("ev_unknown&lt;script&gt;xss()&lt;/script&gt; ×2"));
  assert.ok(liveEvents.html.includes("Còn 2 ngày 12 giờ"));
  assert.ok(
    !liveEvents.html.includes("javascript:alert"),
    "Unsafe bannerColor must be sanitized to fallback hex"
  );
  assert.equal(formatEventCountdown("2026-12-01T00:00:00Z", nowMs), "Đã kết thúc");

  // Leaderboard live
  const liveLb = await loadLiveWikiPage("leaderboard", {
    apiBase: "https://api.pixtel.test",
    fetchImpl: mockFetch,
  });
  assert.equal(liveLb.status, "live");
  assert.ok(liveLb.html.includes("[PRSM]"));
  assert.ok(liveLb.html.includes("Quang Phổ Vệ Binh"));
  assert.ok(liveLb.html.includes("Vệ Binh Lăng Kính"));
  assert.ok(!liveLb.html.includes("<svg>"), "Username HTML must be escaped");

  // 3. Adversarial network failures / sync throws / 401 / partial failure -> ZERO uncaught rejections
  const throwingSyncFetch: FetchLike = () => {
    throw new Error("Synchronous network explosion");
  };
  const errEvents = await loadLiveWikiPage("events", {
    apiBase: "https://api.pixtel.test",
    fetchImpl: throwingSyncFetch,
  });
  assert.equal(errEvents.status, "error");

  const errLb = await loadLiveWikiPage("leaderboard", {
    apiBase: "https://api.pixtel.test",
    fetchImpl: throwingSyncFetch,
  });
  assert.equal(errLb.status, "error");

  const authFetch: FetchLike = async () => jsonResponse(401, { error: "unauthorized" });
  const authEvents = await loadLiveWikiPage("events", {
    apiBase: "https://api.pixtel.test",
    fetchImpl: authFetch,
  });
  assert.equal(authEvents.status, "auth_required");

  const partialFetch: FetchLike = async (input) => {
    const url = String(input);
    if (url.endsWith("/api/leaderboard")) {
      return Promise.reject(new Error("ECONNREFUSED"));
    }
    return jsonResponse(200, {
      rankings: [
        { rank: 1, guildId: "g2", name: "Hội An Toàn", tag: "SAFE", level: 4, xp: 3000, weeklyContribution: 800, memberCount: 12 },
      ],
    });
  };
  const partialLb = await loadLiveWikiPage("leaderboard", {
    apiBase: "https://api.pixtel.test",
    fetchImpl: partialFetch,
  });
  assert.equal(partialLb.status, "partial");
  assert.ok(partialLb.html.includes("Hội An Toàn"));
  assert.ok(partialLb.html.includes("/api/leaderboard"));

  // 4. mountLiveWikiPage controller lifecycle + SEO meta + interactive refresh
  const container = createMockElement("div");
  const listEl = createMockElement("div");
  const countEl = createMockElement("p");
  const searchInput = createMockElement("input");
  const versionSelect = createMockElement("select");
  container.querySelector = (selector: string) => {
    if (selector === "[data-changelog-list]") return listEl;
    if (selector === "[data-changelog-count]") return countEl;
    if (selector === "[data-changelog-search]") return searchInput;
    if (selector === "[data-changelog-version]") return versionSelect;
    return null;
  };
  const controller = await mountLiveWikiPage(
    container as unknown as HTMLElement,
    "changelog",
    {
      changelogData: changelogOnDisk,
      wikiBaseHref: "./wiki/",
    }
  );
  assert.equal(controller.result.status, "live");
  assert.ok(container.innerHTML.includes("Nhật Ký Cập Nhật PIXTEL"));
  searchInput.value = "Monte Carlo";
  searchInput.dispatch("input");
  assert.ok(countEl.textContent.includes(`/${changelogOnDisk.totalEntries}`.replace("/", " / ")));
  assert.ok(listEl.innerHTML.includes("Phase 4"));
  controller.destroy();

  results.push(
    "PASS · Phase 6.5 Live Pages (Codes, Changelog filter/search, Events, Guild+Player Leaderboard & zero-rejection offline/error fallbacks)"
  );
}

export async function runPhase6LiveSeoTests(results: string[] = []): Promise<void> {
  testDevLogParserAndGeneratedSeoArtifacts(results);
  testWikiLinksAndSeoMeta(results);
  await testLivePagesWithMockedFetchAndOfflineFallback(results);
}

const entryArg =
  typeof process !== "undefined" && Array.isArray(process.argv) ? process.argv[1] ?? "" : "";
const isDirectExecution = /phase6LiveSeoTests\.(ts|mts|js|mjs)$/.test(
  entryArg.replace(/\\/g, "/")
);

if (isDirectExecution) {
  const results: string[] = [];
  runPhase6LiveSeoTests(results)
    .then(() => {
      for (const line of results) console.log(line);
      console.log(`ALL ${results.length} PHASE 6 LIVE/SEO TEST GROUPS PASSED.`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
