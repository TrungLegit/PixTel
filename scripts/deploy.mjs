import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const isPreview = args.includes("--preview");
const skipTests = args.includes("--skip-tests");

function getArgValue(flag) {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1].trim();
  const eq = args.find((a) => a.startsWith(`${flag}=`));
  return eq ? eq.slice(flag.length + 1).trim() : "";
}

function runStep(label, cmd, cmdArgs, extraEnv = {}) {
  console.log(`\n==> ${label}: ${cmd} ${cmdArgs.join(" ")}`);
  const useShell = process.platform === "win32" && /\.(?:cmd|bat)$/i.test(cmd);
  const res = spawnSync(cmd, cmdArgs, {
    stdio: "inherit",
    shell: useShell,
    env: { ...process.env, ...extraEnv },
  });
  if (res.status !== 0) {
    throw new Error(`Step failed (${label}) with exit code ${res.status ?? 1}`);
  }
}

function currentGitBranch() {
  try {
    return execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { encoding: "utf8" }).trim() || "main";
  } catch {
    return "main";
  }
}

function normalizeBranchSlug(raw) {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28) || "preview";
}

const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
const projectName = getArgValue("--project") || process.env.CF_PAGES_PROJECT || "pixtel";
const explicitBranch = getArgValue("--branch");
const targetBranch = explicitBranch
  ? normalizeBranchSlug(explicitBranch)
  : isPreview
    ? normalizeBranchSlug(currentGitBranch() === "main" ? `preview-${Date.now().toString(36)}` : currentGitBranch())
    : "main";

function sanitizeProdPublicUrl(raw) {
  const clean = (raw ?? "").trim();
  if (!clean) return "";
  if (/^(?:http|ws):\/\//i.test(clean)) return "";
  try {
    const host = new URL(clean).hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") return "";
    return clean;
  } catch {
    return "";
  }
}

function currentGitCommit() {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim() || "local";
  } catch {
    return "local";
  }
}

runStep("1. Strict secret scan", process.execPath, ["scripts/check-secrets.mjs", "--strict"]);
runStep("2. Export verified map drops", npmCmd, ["run", "export:map-drops"]);
runStep("3. Build Wiki catalog & SEO sitemap/robots", npmCmd, ["run", "build:wiki"]);
runStep("4. Typecheck client & server", npmCmd, ["run", "typecheck"]);
if (!skipTests && args.includes("--with-tests")) {
  runStep("5. Run automated feature tests", npmCmd, ["test"]);
}
runStep("5. Build production bundle (dist/)", npmCmd, ["run", "build"], {
  VITE_BASE_PATH: process.env.VITE_BASE_PATH || "./",
  VITE_API_URL: sanitizeProdPublicUrl(process.env.VITE_API_URL),
  VITE_WS_URL: sanitizeProdPublicUrl(process.env.VITE_WS_URL),
  VITE_SERVER_URL: sanitizeProdPublicUrl(process.env.VITE_SERVER_URL),
  VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL || "https://evdjkyqvohdisonvhfmv.supabase.co",
  VITE_SUPABASE_ANON_KEY:
    process.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_3ckvJIkaYP1LQuMCtU7Qnw_gvBjNjsV",
});

writeFileSync(
  join(process.cwd(), "dist/version.json"),
  JSON.stringify(
    {
      commit: currentGitCommit(),
      branch: targetBranch,
      builtAt: new Date().toISOString(),
      source: "deploy-script",
    },
    null,
    2
  ) + "\n",
  "utf8"
);

const requiredOutputs = [
  "dist/index.html",
  "dist/admin.html",
  "dist/wiki/index.html",
  "dist/404.html",
  "dist/_headers",
  "dist/_redirects",
  "dist/_worker.js",
  "dist/version.json",
  "dist/sw.js",
  "dist/manifest.webmanifest",
  "dist/sitemap.xml",
  "dist/robots.txt",
  "dist/data/wiki-catalog.json",
  "dist/data/wiki-changelog.json",
  "dist/sfx/manifest.json",
];

for (const rel of requiredOutputs) {
  if (!existsSync(join(process.cwd(), rel))) {
    throw new Error(`Missing required build output in dist/: ${rel}`);
  }
}
console.log(`\n✓ Verified ${requiredOutputs.length}/${requiredOutputs.length} production artifacts inside dist/.`);

if (dryRun) {
  console.log(
    `\n[DRY-RUN] Ready to deploy to Cloudflare Pages project "${projectName}" (branch "${targetBranch}" -> https://${
      targetBranch === "main" ? projectName : `${targetBranch}.${projectName}`
    }.pages.dev/).`
  );
  process.exit(0);
}

try {
  runStep("6. Deploy dist/ to Cloudflare Pages", npxCmd, [
    "--yes",
    "wrangler@latest",
    "pages",
    "deploy",
    "dist",
    "--project-name",
    projectName,
    "--branch",
    targetBranch,
  ]);
} catch (err) {
  console.error(
    "\nCloudflare Pages deploy failed. Ensure you ran `npx wrangler login` once OR set CLOUDFLARE_API_TOKEN & CLOUDFLARE_ACCOUNT_ID."
  );
  throw err;
}
