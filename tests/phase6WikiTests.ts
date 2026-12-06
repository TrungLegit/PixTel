import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startCoopServer } from "../server/coopServer";
import type { PlayerDataRepository } from "../server/playerDataRepository";
import { WIKI_GUIDES } from "../src/wiki/guidesData";
import { ITEMS } from "../src/data/items";
import { mountWikiApp } from "../src/wiki/wikiApp";
import type { WikiCatalogData } from "../src/wiki/wikiTypes";
import { createMockDomEnv } from "./phase6ShellTests";

function createPublicRepoStub(): PlayerDataRepository {
  return {
    getUsername: async () => null,
    getPublicPlayerLeaderboard: async (limit: number) =>
      [
        {
          username: "PublicTester",
          classId: "prism_knight",
          level: 42,
          score: 18500,
          bossKills: 19,
          metricLabel: "Tầng Thử Thách 42",
          guildTag: "WIKI",
        },
      ].slice(0, limit),
    getSave: async () => null,
    putSave: async () => {
      throw new Error("putSave must not be called by read-only Wiki public endpoints");
    },
    cleanupExpiredIdempotencyKeys: async () => 0,
  };
}

/** Runs integrated Phase 6 Wiki build, server public API, and full-catalog mount checks. */
export async function runPhase6WikiTests(results: string[] = []): Promise<void> {
  const root = process.cwd();

  // 1. Read real generated catalog & changelog JSON produced by `npm run build:wiki`
  const catalogPath = path.join(root, "public", "data", "wiki-catalog.json");
  const changelogPath = path.join(root, "public", "data", "wiki-changelog.json");
  assert.equal(fs.existsSync(catalogPath), true, "public/data/wiki-catalog.json must exist");
  assert.equal(fs.existsSync(changelogPath), true, "public/data/wiki-changelog.json must exist");

  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8")) as WikiCatalogData;
  const changelog = JSON.parse(fs.readFileSync(changelogPath, "utf8")) as {
    totalEntries: number;
    entries: unknown[];
  };
  const expectedItemCount = Object.keys(ITEMS).length;
  const itemsArray = Array.isArray(catalog.items) ? catalog.items : Object.values(catalog.items);
  assert.equal(itemsArray.length, expectedItemCount, `Wiki catalog should include all ${expectedItemCount} items including ev_* items`);
  assert.ok(itemsArray.some((item) => item.id.startsWith("ev_")), "Catalog should contain Phase 7 event items");
  assert.equal(WIKI_GUIDES.length, 6, "Expected all 6 authored Vietnamese guides");
  assert.ok(changelog.totalEntries >= 10, "Expected parsed DEV_LOG changelog entries");

  // 2. Boot real CoopServer & verify unauthenticated public Wiki endpoints leak ZERO secrets/PII
  const srv = await startCoopServer(0, "127.0.0.1", {
    repository: createPublicRepoStub(),
    accountVerifier: {
      getUserId: async () => null,
    },
  });
  const baseUrl = `http://127.0.0.1:${srv.port}`;

  try {
    await srv.giftCodeService.createCode({
      code: "WIKI-OPEN-2026",
      campaign: "public",
      maxTotalUses: 100,
      minLevel: 1,
      rewards: { gold: 750, items: [{ defId: "pot_hp_small", qty: 3 }] },
    });
    await srv.giftCodeService.createCode({
      code: "SECRET-VIP-CODE",
      campaign: "vip_private",
      maxTotalUses: 5,
      minLevel: 1,
      rewards: { gold: 9999 },
    });

    const [lbRes, evRes, codeRes] = await Promise.all([
      fetch(`${baseUrl}/api/leaderboard`),
      fetch(`${baseUrl}/api/events/active`),
      fetch(`${baseUrl}/api/giftcodes/public`),
    ]);

    assert.equal(lbRes.status, 200);
    assert.equal(evRes.status, 200);
    assert.equal(codeRes.status, 200);

    const lbText = await lbRes.text();
    const evText = await evRes.text();
    const codeText = await codeRes.text();

    const lbJson = JSON.parse(lbText) as { players: Array<{ username: string; userId: string }>; guilds: unknown[] };
    const evJson = JSON.parse(evText) as { events: Array<{ id: string }> };
    const codeJson = JSON.parse(codeText) as { codes: Array<{ code: string; campaign: string }> };

    assert.ok(lbJson.players.some((p) => p.username === "PublicTester"));
    assert.ok(lbJson.players.every((p) => p.userId.startsWith("lb-")), "Leaderboard must use anonymized rank IDs");
    assert.ok(Array.isArray(lbJson.guilds));
    assert.ok(evJson.events.some((e) => e.id === "ev_chroma_festival_2026"));
    assert.ok(codeJson.codes.some((c) => c.code === "WIKI-OPEN-2026"));
    assert.ok(
      !codeJson.codes.some((c) => c.code === "SECRET-VIP-CODE"),
      "Private non-public campaign gift codes must never be exposed on /api/giftcodes/public"
    );

    for (const rawPayload of [lbText, evText, codeText]) {
      assert.ok(!/service_role|jwt|password|secret|@/.test(rawPayload.toLowerCase()), "No sensitive fields or emails in public payloads");
    }

    // 3. Full-catalog mountWikiApp test wired to live server endpoints & isolated mock DOM
    const env = createMockDomEnv("#home");
    const fetchWithLocalAssets = async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = String(input);
      if (urlStr.endsWith("/data/wiki-changelog.json") || urlStr.endsWith("data/wiki-changelog.json")) {
        return new Response(JSON.stringify(changelog), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (urlStr.endsWith("/data/wiki-catalog.json") || urlStr.endsWith("data/wiki-catalog.json")) {
        return new Response(JSON.stringify(catalog), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return fetch(input, init);
    };

    const app = mountWikiApp({
      doc: env.doc,
      win: env.win,
      storage: env.storage,
      catalog,
      apiBase: baseUrl,
      fetchImpl: fetchWithLocalAssets as typeof fetch,
      onRouteMeta: () => {},
    });
    assert.ok(app, "mountWikiApp must mount cleanly on #wiki-app");
    await app.render();

    const content = env.mockRoot.querySelector("#wiki-content")!;
    assert.ok(content.innerHTML.includes(String(expectedItemCount)), `Home stats must show all ${expectedItemCount} items`);

    // Items page keeps spoilers hidden until explicitly revealed
    await app.navigate("#items");
    assert.ok(content.innerHTML.includes("Kiếm Khiên Khởi Nguyên"));
    assert.ok(!content.innerHTML.includes("Kiếm Thất Sắc Nguyên Thủy"));
    const revealBtn = env.mockRoot.querySelector('[data-reveal-spoiler="item:hid_craft_prism_blade"]');
    assert.ok(revealBtn, "Expected spoiler reveal button for hid_craft_prism_blade");
    revealBtn.click();
    await Promise.resolve();
    assert.ok(content.innerHTML.includes("Kiếm Thất Sắc Nguyên Thủy"));
    assert.equal(app.getState().showSpoilers, false);

    // Deep-links across catalog, authored guide & live server pages
    await app.navigate("#item/wpn_starter");
    assert.ok(content.innerHTML.includes("wpn_starter"));

    await app.navigate("#guide/first-7-days");
    assert.ok(content.innerHTML.includes("Lộ Trình 7 Ngày Đầu"));

    await app.navigate("#codes");
    assert.ok(content.innerHTML.includes("WIKI-OPEN-2026"));
    assert.ok(!content.innerHTML.includes("SECRET-VIP-CODE"));

    await app.navigate("#events");
    assert.ok(content.innerHTML.includes("Lễ Hội Sắc Quang"));

    await app.navigate("#leaderboard");
    assert.ok(content.innerHTML.includes("PublicTester"));

    await app.navigate("#changelog");
    await Promise.resolve();
    assert.ok(content.innerHTML.includes("Nhật Ký Cập Nhật PIXTEL"));

    app.destroy();
  } finally {
    await srv.close();
  }

  // 4. Multi-entry Vite config, SW, SEO artifacts & optional built `dist/` outputs
  const viteConfig = fs.readFileSync(path.join(root, "vite.config.ts"), "utf8");
  assert.ok(viteConfig.includes("wiki: resolve(__dirname, \"wiki/index.html\")"), "Vite multi-entry wiki build configured");

  const swSource = fs.readFileSync(path.join(root, "public", "sw.js"), "utf8");
  assert.ok(swSource.includes("/wiki") && swSource.includes("./wiki/index.html"), "SW includes /wiki offline fallback");

  const wikiHtml = fs.readFileSync(path.join(root, "wiki", "index.html"), "utf8");
  assert.ok(wikiHtml.includes('property="og:title"') && wikiHtml.includes('rel="canonical"'), "wiki/index.html has OpenGraph & canonical SEO tags");

  // Independent CI/CD & Cloudflare Pages static hosting artifacts
  const gitlabCi = fs.readFileSync(path.join(root, ".gitlab-ci.yml"), "utf8");
  assert.ok(gitlabCi.includes("export:map-drops") && gitlabCi.includes("build:wiki"), "GitLab CI builds Wiki data before Vite build");
  assert.ok(gitlabCi.includes("wrangler"), "GitLab CI deploys static bundle to Cloudflare Pages");
  assert.ok(
    fs.existsSync(path.join(root, ".github", "workflows", "deploy-pages.yml")),
    "GitHub Actions deploy-pages.yml workflow must exist"
  );
  assert.ok(
    fs.existsSync(path.join(root, "public", "_worker.js")),
    "Cloudflare Pages auto-sync _worker.js must exist"
  );
  assert.ok(fs.existsSync(path.join(root, "public", "_headers")), "Cloudflare Pages _headers must exist");
  assert.ok(fs.existsSync(path.join(root, "public", "_redirects")), "Cloudflare Pages _redirects must exist");
  assert.ok(fs.existsSync(path.join(root, "public", "404.html")), "Static fallback 404.html must exist");
  assert.ok(fs.existsSync(path.join(root, "scripts", "deploy.mjs")), "Single-command CLI deploy script must exist");

  assert.equal(fs.existsSync(path.join(root, "public", "sitemap.xml")), true);
  assert.equal(fs.existsSync(path.join(root, "public", "robots.txt")), true);

  // CI runs `npm test` before `npm run build`, so check built `dist/` bundle whenever present.
  const distWikiHtml = path.join(root, "dist", "wiki", "index.html");
  if (fs.existsSync(distWikiHtml)) {
    for (const rel of [
      "dist/index.html",
      "dist/wiki/index.html",
      "dist/data/wiki-catalog.json",
      "dist/data/wiki-changelog.json",
      "dist/sitemap.xml",
      "dist/robots.txt",
    ]) {
      assert.equal(fs.existsSync(path.join(root, rel)), true, `Built Pages artifact missing: ${rel}`);
    }
  }

  results.push(
    `PASS · Phase 6.7 Wiki E2E Suite (Public Routes Privacy, Full ${expectedItemCount}-Item Catalog Mount, Spoiler Guard & Multi-Entry Build)`
  );
}

const normalizeFsPath = (p: string): string =>
  process.platform === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p);
const selfFilePath = fileURLToPath(import.meta.url);
const isDirectExecution =
  Boolean(process.argv[1]) &&
  normalizeFsPath(process.argv[1]) === normalizeFsPath(selfFilePath) &&
  path.basename(selfFilePath).startsWith("phase6WikiTests");

if (isDirectExecution) {
  const out: string[] = [];
  runPhase6WikiTests(out)
    .then(() => {
      for (const line of out) console.log(line);
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}
