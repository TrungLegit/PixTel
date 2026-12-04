import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CLASSES } from "../src/data/classes";
import { ELEMENT_META, REACTION_SPECS } from "../src/data/elements";
import { MAP_CATALOG } from "../src/data/maps";
import {
  escapeHtml,
  extractMarkdownHeadings,
  renderInlineMarkdown,
  renderMarkdownToHtml,
  sanitizeLinkUrl,
  slugifyHeading,
} from "../src/wiki/markdownRenderer";
import {
  WIKI_GUIDES,
  WIKI_GUIDE_SLUGS,
  getGuideBySlug,
  renderGuideHtml,
  renderGuidesIndexHtml,
} from "../src/wiki/guidesData";

const EXPECTED_GUIDE_SLUGS = [
  "first-7-days",
  "combat-and-counterplay",
  "class-builds",
  "trade-guild-chat",
  "faq",
  "community-rules",
] as const;

function stripFencedCode(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let activeFence: string | null = null;
  for (const line of lines) {
    if (activeFence) {
      const trimmed = line.trim();
      if (trimmed.startsWith(activeFence) && /^([`~]+)\s*$/.test(trimmed)) {
        activeFence = null;
      }
      continue;
    }
    const fence = /^\s*(```+|~~~+)/.exec(line);
    if (fence) {
      activeFence = fence[1];
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

function assertNoEmptySections(markdown: string, fileName: string): void {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let activeFence: string | null = null;
  const headings: { lineIdx: number; level: number; text: string }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (activeFence) {
      const trimmed = line.trim();
      if (trimmed.startsWith(activeFence) && /^([`~]+)\s*$/.test(trimmed)) {
        activeFence = null;
      }
      continue;
    }
    const fence = /^\s*(```+|~~~+)/.exec(line);
    if (fence) {
      activeFence = fence[1];
      continue;
    }
    const heading = /^(#{1,4})\s+(.+?)\s*$/.exec(line);
    if (heading) {
      headings.push({ lineIdx: i, level: heading[1].length, text: heading[2] });
    }
  }

  assert.ok(headings.length >= 3, `${fileName} must contain at least 3 headings`);
  assert.equal(headings[0].level, 1, `${fileName} must begin with an h1 heading`);

  for (let h = 0; h < headings.length; h++) {
    const cur = headings[h];
    const next = headings[h + 1];
    const endIdx = next ? next.lineIdx : lines.length;
    const bodyLines = lines
      .slice(cur.lineIdx + 1, endIdx)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !/^(-{3,}|\*{3,}|_{3,})$/.test(l));

    const hasSubHeadingWithBody = next && next.level > cur.level;
    assert.ok(
      bodyLines.length > 0 || hasSubHeadingWithBody,
      `${fileName}: section '${cur.text}' (line ${cur.lineIdx + 1}) must not be empty`
    );
  }
}

function testMarkdownRendererXssAndSyntax(): void {
  // 1. Raw HTML injection across every Markdown context must be escaped
  const xssVectors = [
    `<script>alert("xss")</script>`,
    `<img src=x onerror=alert(1)>`,
    `<svg onload=alert(1)>`,
    `<iframe src="https://evil.test"></iframe>`,
    `> [!TIP]\n> <script>alert("callout")</script>`,
    `| Col A | Col B |\n| --- | --- |\n| <script>1</script> | <img src=x onerror=alert(2)> |`,
    `# Heading <svg onload=alert(1)>`,
    `- List item <script>alert(3)</script>`,
    "```html\n<script>alert(4)</script>\n```",
    "Inline `<script>alert(5)</script>` code",
  ];

  for (const payload of xssVectors) {
    const rendered = renderMarkdownToHtml(payload);
    assert.equal(/<script\b/i.test(rendered), false, `Raw <script> leaked for: ${payload}`);
    assert.equal(/<img\b/i.test(rendered), false, `Raw <img> leaked for: ${payload}`);
    assert.equal(/<svg\b/i.test(rendered), false, `Raw <svg> leaked for: ${payload}`);
    assert.equal(/<iframe\b/i.test(rendered), false, `Raw <iframe> leaked for: ${payload}`);
    assert.equal(/<[^>]*\son(?:error|load|click)\s*=/i.test(rendered), false, `Raw event attr leaked for: ${payload}`);
    assert.ok(rendered.includes("&lt;"), `Payload must be HTML-escaped for: ${payload}`);
  }

  // 2. Unsafe URLs in Markdown links/images must NEVER become clickable <a href> or <img>
  const unsafeUrls = [
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "java\tscript:alert(1)",
    "javascript&#58;alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "//evil.example/phish",
    "https://evil.example\" onclick=\"alert(1)",
  ];

  for (const badUrl of unsafeUrls) {
    const sanitized = sanitizeLinkUrl(badUrl);
    assert.equal(sanitized.isSafe, false, `Unsafe URL must be rejected: ${badUrl}`);
    const html = renderMarkdownToHtml(`[Click](${badUrl}) and ![Pic](${badUrl})`);
    assert.equal(/<a\b/i.test(html), false, `Unsafe link rendered <a>: ${badUrl}`);
    assert.equal(/<img\b/i.test(html), false, `Unsafe image rendered <img>: ${badUrl}`);
  }

  // 3. Safe links + nested inline code in link labels + snake_case preservation
  const safeHtml = renderMarkdownToHtml(
    [
      "## 1. Chiến Đấu & `prism_knight`",
      "",
      "Xem [Mục 1](#1-chien-dau-prism-knight) hoặc [Trang Chủ](https://trunglegit.github.io/PixTel/).",
      "",
      "ID mẫu: `boss_the_eraser` và prism_knight và mat_iron_ore.",
      "",
      "1. Bước một",
      "  - Nhánh con",
      "2. Bước hai với **đậm** và *nghiêng*",
      "",
      "> [!WARNING]",
      "> Cảnh báo *an toàn* & `mat_pigment_red`.",
    ].join("\n")
  );

  assert.ok(safeHtml.includes(`id="1-chien-dau-prism-knight"`), "Heading id normalizes Vietnamese cleanly");
  assert.ok(safeHtml.includes(`href="#1-chien-dau-prism-knight"`), "Safe #anchor link renders");
  assert.ok(
    safeHtml.includes(`href="https://trunglegit.github.io/PixTel/" target="_blank" rel="noopener noreferrer"`),
    "Safe https:// link renders with noopener noreferrer"
  );
  assert.equal(safeHtml.includes("<em>knight</em>"), false, "Underscores inside snake_case must not italicize");
  assert.ok(safeHtml.includes("<ul><li>Nhánh con</li></ul>"), "Nested list renders inside parent list item");
  assert.ok(safeHtml.includes("md-callout-warning"), "Callout warning class renders");
  assert.ok(safeHtml.includes("<strong>đậm</strong>") && safeHtml.includes("<em>nghiêng</em>"));

  const codeInLink = renderInlineMarkdown("[**Xem** `<script>`](https://example.com/?a=1&b=2)");
  assert.ok(
    codeInLink.includes(`<code>&lt;script&gt;</code>`) &&
      codeInLink.includes(`href="https://example.com/?a=1&amp;b=2"`),
    "Inline code inside link label remains escaped and intact"
  );
  assert.equal(escapeHtml(`a&b<c>"d"'e'`), "a&amp;b&lt;c&gt;&quot;d&quot;&#39;e&#39;");
  assert.equal(slugifyHeading("Đôi Mắt Của Kael (+5)"), "doi-mat-cua-kael-5");
}

function testGuidesParityAnchorsAndAccuracy(): void {
  const root = process.cwd();
  const guidesDir = path.join(root, "docs", "wiki-guides");
  assert.equal(fs.existsSync(guidesDir), true, "docs/wiki-guides directory must exist");

  assert.deepEqual([...WIKI_GUIDE_SLUGS], [...EXPECTED_GUIDE_SLUGS], "WIKI_GUIDES slugs match expected 6 guides");
  assert.equal(WIKI_GUIDES.length, 6);

  const mdFilesOnDisk = fs.readdirSync(guidesDir).filter((f) => f.endsWith(".md")).sort();
  assert.deepEqual(
    mdFilesOnDisk,
    EXPECTED_GUIDE_SLUGS.map((s) => `${s}.md`).sort(),
    "docs/wiki-guides/*.md files match WIKI_GUIDES 1-to-1"
  );

  for (const guide of WIKI_GUIDES) {
    const filePath = path.join(guidesDir, guide.fileName);
    const diskMd = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
    const guideMd = guide.markdown.replace(/\r\n/g, "\n");
    assert.equal(guideMd, diskMd, `guidesData.ts content for '${guide.slug}' must match ${guide.fileName}`);
    assert.ok(diskMd.trim().length > 800, `${guide.fileName} must be thorough (> 800 chars)`);

    assertNoEmptySections(diskMd, guide.fileName);

    const headings = extractMarkdownHeadings(diskMd);
    const headingIds = new Set(headings.map((h) => h.id));
    assert.ok(headings.length >= 5, `${guide.fileName} has structured headings`);

    // Verify every internal #anchor link in Markdown resolves cleanly to a generated heading id
    const strippedCode = stripFencedCode(diskMd);
    for (const match of strippedCode.matchAll(/\[[^\]]+\]\((#[^)\s]+)\)/g)) {
      const target = match[1];
      if (target.startsWith("#guide/")) {
        const refSlug = target.slice("#guide/".length);
        assert.ok(getGuideBySlug(refSlug), `${guide.fileName}: broken cross-guide link ${target}`);
      } else {
        const anchorId = target.slice(1);
        assert.ok(
          headingIds.has(anchorId),
          `${guide.fileName}: broken internal anchor '${target}' (valid: ${[...headingIds].join(", ")})`
        );
      }
    }

    const html = renderGuideHtml(guide.slug);
    assert.ok(html.includes(`data-guide-slug="${guide.slug}"`));
    assert.ok(html.includes("<h1 ") && html.includes("<h2 "));
    assert.equal(/<script\b/i.test(html), false);
    for (const h of headings) {
      assert.ok(html.includes(`id="${h.id}"`), `${guide.fileName}: rendered HTML includes id="${h.id}"`);
    }
  }

  // Missing slug fallback must safely escape input
  const missingHtml = renderGuideHtml(`<script>bad</script>`);
  assert.ok(missingHtml.includes("&lt;script&gt;bad&lt;/script&gt;"));
  assert.equal(/<script\b/i.test(missingHtml), false);

  const indexHtml = renderGuidesIndexHtml();
  for (const slug of EXPECTED_GUIDE_SLUGS) {
    assert.ok(indexHtml.includes(`#guide/${slug}`), `Guides index links to #guide/${slug}`);
  }

  // Game-fact verification across authored guides
  const bySlug = new Map(WIKI_GUIDES.map((g) => [g.slug, g.markdown]));

  const first7 = bySlug.get("first-7-days")!;
  for (const token of ["Rương Tân Thủ", "Thị Trấn Khởi Nguyên", "UTC+7", "WASD", "LMB", "Space", "[E]", "[Q]", "[F]", "[M]", "[I]", "[P]", "[G]", "[K]"]) {
    assert.ok(first7.includes(token), `first-7-days.md covers '${token}'`);
  }
  for (const mapEntry of Object.values(MAP_CATALOG)) {
    assert.ok(first7.includes(mapEntry.id), `first-7-days.md covers mapId '${mapEntry.id}'`);
  }

  const combat = bySlug.get("combat-and-counterplay")!;
  for (const token of ["PIXTEL v3.8", "Stamina", "Just-Charge", "Chroma Dodge", "0.14s", "Just-Parry", "Bleach Shield", "The Eraser"]) {
    assert.ok(combat.includes(token), `combat-and-counterplay.md covers '${token}'`);
  }
  for (const meta of Object.values(ELEMENT_META)) {
    assert.ok(combat.includes(meta.name), `combat-and-counterplay.md includes element '${meta.name}'`);
  }
  for (const reaction of REACTION_SPECS) {
    assert.ok(combat.includes(reaction.vnName), `combat-and-counterplay.md includes reaction '${reaction.vnName}'`);
  }

  const builds = bySlug.get("class-builds")!;
  for (const cls of CLASSES) {
    assert.ok(
      builds.toLowerCase().includes(cls.name.toLowerCase()),
      `class-builds.md includes class '${cls.name}'`
    );
  }
  for (const token of ["+5", "Sắc Tố", "Set Bonus", "Độc Lạ", "dropOnly"]) {
    assert.ok(builds.includes(token), `class-builds.md covers '${token}'`);
  }

  const tradeGuild = bySlug.get("trade-guild-chat")!;
  for (const token of ["Trade Escrow", "96px", "offerRevision", "30 giây", "[G]", "[K]", "500 Vàng", "Kho Bang", "/friends", "/blocked", "/friend", "/unfriend", "/block", "/unblock", "/report"]) {
    assert.ok(tradeGuild.includes(token), `trade-guild-chat.md covers '${token}'`);
  }

  const faq = bySlug.get("faq")!;
  for (const token of ["Guest", "Supabase", "Cloud Save", "40", "80", "Hòm Thư", "Pity", "10", "25", "PWA"]) {
    assert.ok(faq.includes(token), `faq.md covers '${token}'`);
  }

  const rules = bySlug.get("community-rules")!;
  for (const token of ["Trade Escrow", "Mute", "30 giây", "7 ngày", "/block", "/report"]) {
    assert.ok(rules.includes(token), `community-rules.md covers '${token}'`);
  }
}

function testContributingDoc(): void {
  const contribPath = path.join(process.cwd(), "CONTRIBUTING.md");
  assert.equal(fs.existsSync(contribPath), true, "CONTRIBUTING.md must exist");
  const content = fs.readFileSync(contribPath, "utf8");

  const requiredTokens = [
    "npm install",
    ".env.example",
    "DEV_LOG.md",
    ".brain/",
    "docs/PROGRESS.md",
    "export:map-drops",
    "build:wiki",
    "typecheck",
    "npm test",
    "npm run build",
    "build:server",
    "check-secrets.mjs",
    "git diff --check",
    "docs/wiki-guides/",
    "tests/phase6GuidesTests.ts",
  ];
  for (const token of requiredTokens) {
    assert.ok(content.includes(token), `CONTRIBUTING.md covers required item '${token}'`);
  }
}

/** Runs all Phase 6 Item 4 & CONTRIBUTING.md tests cleanly and returns summary entries. */
export function runPhase6GuidesTests(results: string[] = []): string[] {
  testMarkdownRendererXssAndSyntax();
  testGuidesParityAnchorsAndAccuracy();
  testContributingDoc();
  results.push(
    `PASS · Phase 6 Guides (XSS-safe Markdown renderer, ${WIKI_GUIDES.length}/6 VN guides parity/anchors/facts, CONTRIBUTING.md)`
  );
  return results;
}

const normalizeFsPath = (p: string): string =>
  process.platform === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p);
const selfFilePath = fileURLToPath(import.meta.url);
const isDirectExecution =
  Boolean(process.argv[1]) &&
  normalizeFsPath(process.argv[1]) === normalizeFsPath(selfFilePath) &&
  path.basename(selfFilePath).startsWith("phase6GuidesTests");

if (isDirectExecution) {
  const results = runPhase6GuidesTests();
  for (const line of results) console.log(line);
}
