import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyUiFontScale,
  computeContrastRatio,
  computeScaledFontTokens,
  loadUiFontScale,
  normalizeAsciiPixelFallback,
  PIXTEL_WCAG_COLOR_PAIRS,
  snapEvenPx,
  UI_FONT_SCALE_STORAGE_KEY,
} from "../src/utils/typography";
import { rasterText, textWidth } from "../src/vfx/pixelfx/core/font.js";
import { createWikiApp } from "../src/wiki/wikiApp";
import { WIKI_STYLE_ELEMENT_ID } from "../src/wiki/wikiStyles";
import { createMockDomEnv } from "./phase6ShellTests";

/** Verifies PIXTEL Redesign Step 1 typography rules, WCAG AA contrast, Vietnamese glyphs, and scaling controls. */
export async function runRedesignFontTests(results: string[] = []): Promise<void> {
  const root = process.cwd();

  // 1. Even-pixel snapping & scaled typography tokens across Small / Medium / Large
  assert.equal(snapEvenPx(9, 12), 12);
  assert.equal(snapEvenPx(10.5, 12), 12);
  assert.equal(snapEvenPx(11.4, 12), 12);
  assert.equal(snapEvenPx(13.5, 12), 14);
  assert.equal(snapEvenPx(15, 12), 16);
  assert.equal(snapEvenPx(17, 12), 18);
  assert.equal(snapEvenPx(Number.NaN, 14), 14);

  for (const preset of ["sm", "md", "lg"] as const) {
    const tokens = computeScaledFontTokens(preset);
    for (const px of [
      tokens.fsXs,
      tokens.fsSm,
      tokens.fsBase,
      tokens.fsMd,
      tokens.fsLg,
      tokens.fsXl,
      tokens.fsTitle,
    ]) {
      assert.equal(Number.isInteger(px), true, `${preset} token must be integer pixel`);
      assert.equal(px % 2, 0, `${preset} token ${px}px must be even`);
      assert.equal(px >= 12, true, `${preset} token ${px}px must be >= 12px`);
    }
    assert.equal(tokens.fsBase >= 14, true, `${preset} base prose font must be >= 14px`);
  }

  // 2. WCAG AA contrast verification (>= 4.5:1) across main & muted palette pairs
  for (const pair of PIXTEL_WCAG_COLOR_PAIRS) {
    const ratio = computeContrastRatio(pair.fg, pair.bg);
    assert.ok(
      ratio >= pair.minRatio,
      `${pair.name} contrast ratio ${ratio.toFixed(2)} must be >= ${pair.minRatio}`
    );
  }

  // 3. Audit all CSS stylesheets and src/ui/*.ts inline font-size styles for even integer >= 12px
  const cssAuditFiles = [
    "style.css",
    "wiki/index.html",
    "src/wiki/wikiStyles.ts",
    "src/ui/liveOpsStyles.ts",
    "src/ui/tradeGuildStyles.ts",
    ...fs
      .readdirSync(path.join(root, "src", "ui"))
      .filter((f) => f.endsWith(".ts"))
      .map((f) => path.join("src", "ui", f)),
  ];
  for (const relPath of cssAuditFiles) {
    const content = fs.readFileSync(path.join(root, relPath), "utf8");
    for (const match of content.matchAll(/font-size\s*:\s*(\d+(?:\.\d+)?)px/gi)) {
      const px = Number(match[1]);
      assert.equal(Number.isInteger(px), true, `Fractional font-size disallowed in ${relPath}: ${match[0]}`);
      assert.equal(px >= 12, true, `Too small font-size (<12px) in ${relPath}: ${match[0]}`);
      assert.equal(px % 2, 0, `Odd pixel font-size disallowed in ${relPath}: ${match[0]}`);
    }
  }

  // 4. Verify Be Vietnam Pro font pairing & non-overlapping chat z-index in CSS + Pause HTML
  const styleCss = fs.readFileSync(path.join(root, "style.css"), "utf8");
  assert.ok(styleCss.includes('"Be Vietnam Pro"'), "style.css must declare Be Vietnam Pro for Vietnamese prose");
  assert.ok(styleCss.includes("z-index: 34;"), ".game-chat z-index must sit cleanly below .modal-backdrop (40)");

  const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
  for (const preset of ["sm", "md", "lg"]) {
    assert.ok(
      indexHtml.includes(`data-font-scale-btn="${preset}"`),
      `Pause modal missing Font Size preset button '${preset}'`
    );
  }

  // 5. Bitmap pixelfx font fallback folds Vietnamese diacritics instead of blanking letters
  assert.equal(normalizeAsciiPixelFallback("Nguyễn Hữu Lộc · đ Đ ư ơ ễ ặ"), "Nguyen Huu Loc · d D u o e a");
  assert.equal(textWidth("GỤC", "mini"), textWidth("GUC", "mini"));
  let inkedPixels = 0;
  rasterText("GỤC", "mini", () => {
    inkedPixels++;
  });
  assert.ok(inkedPixels > 0, "rasterText must plot visible pixels for accented Vietnamese strings");

  // 6. Font scale persistence & DOM synchronization across game + /wiki Topbar controls
  const env = createMockDomEnv("#home");
  const cssVars = new Map<string, string>();
  (env.mockDoc.documentElement as unknown as { style: { setProperty: (k: string, v: string) => void } }).style = {
    setProperty: (k: string, v: string) => cssVars.set(k, v),
  };

  assert.equal(loadUiFontScale(env.storage), "sm");
  const mdTokens = applyUiFontScale("md", env.doc, env.storage);
  assert.equal(mdTokens.fsBase, 16);
  assert.equal(env.storage.getItem(UI_FONT_SCALE_STORAGE_KEY), "md");
  assert.equal(env.mockDoc.documentElement.getAttribute("data-font-scale"), "md");
  assert.equal(cssVars.get("--fs-base"), "16px");

  const wikiApp = createWikiApp(env.root, {
    doc: env.doc,
    win: env.win,
    storage: env.storage,
    apiBase: "",
    onRouteMeta: () => {},
  });
  await wikiApp.render();
  const wikiStyleTag = env.mockDoc.head.querySelector(`#${WIKI_STYLE_ELEMENT_ID}`);
  assert.ok((wikiStyleTag?.textContent ?? "").includes('"Be Vietnam Pro"'));

  const lgBtn = env.mockRoot.querySelector('[data-wiki-font-scale="lg"]');
  assert.ok(lgBtn, "Wiki topbar must include 130% Font Size switch button");
  lgBtn.click();
  assert.equal(env.storage.getItem(UI_FONT_SCALE_STORAGE_KEY), "lg");
  assert.equal(cssVars.get("--fs-base"), "18px");
  assert.equal(lgBtn.getAttribute("aria-pressed"), "true");
  wikiApp.destroy();

  // 7. License attribution in docs/CREDITS.md & Before/After screenshots
  const creditsMd = fs.readFileSync(path.join(root, "docs", "CREDITS.md"), "utf8");
  assert.ok(creditsMd.includes("SIL Open Font License 1.1"));
  assert.ok(creditsMd.includes("Be Vietnam Pro"));
  assert.ok(creditsMd.includes("Pixelify Sans"));
  assert.ok(creditsMd.includes("PixTel Digits"));
  for (const shot of [
    "before-home-vi.png",
    "after-home-vi.png",
    "before-gameplay-hud-canvas.png",
    "after-gameplay-hud-canvas.png",
    "before-tooltip-pause.png",
    "after-tooltip-pause.png",
    "before-wiki-guide.png",
    "after-wiki-guide.png",
  ]) {
    const shotPath = path.join(root, "docs", "media", "font-readability", shot);
    assert.equal(fs.existsSync(shotPath), true, `Missing visual verification screenshot: ${shot}`);
  }

  results.push(
    "PASS · Redesign Step 1 Typography (Be Vietnam Pro + Pixelify Sans, Even Px >= 12, WCAG AA, Font Scale & CREDITS)"
  );
}

const normalizeFsPath = (p: string): string =>
  process.platform === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p);
const selfFilePath = fileURLToPath(import.meta.url);
const isDirectExecution =
  Boolean(process.argv[1]) &&
  normalizeFsPath(process.argv[1]) === normalizeFsPath(selfFilePath) &&
  path.basename(selfFilePath).startsWith("redesignFontTests");

if (isDirectExecution) {
  const out: string[] = [];
  runRedesignFontTests(out)
    .then(() => {
      for (const line of out) console.log(line);
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}
