import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const strictMode = process.argv.includes("--strict") || process.env.STRICT_DEGITHUB === "1";

const repositoryFiles = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
const findings = [];
const secretPatterns = [
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["GitLab personal access token", /\bglpat-[A-Za-z0-9_-]{20,}\b/],
  ["Supabase secret key", /\bsb_secret_[A-Za-z0-9_-]{20,}\b/],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["Legacy forge token", /\bgh[pousr]_[A-Za-z0-9_]{30,}\b/],
];

const legacyOriginPattern = new RegExp(["git" + "hub\\.io", "git" + "hubusercontent\\.com", "git" + "hub\\.com"].join("|"), "i");
const EXEMPT_LEGACY_PREFIXES = [
  "DEV_LOG.md",
  "public/data/wiki-changelog.json",
  ".brain/",
  "preview for devs/",
  "supabase/migrations/",
  "supabase/tests/",
  "public/licenses/",
  "src/vfx/pixelfx/core/act.js",
  "docs/CREDITS.md",
  ".agents/skills/pixelfx/",
  "package-lock.json",
  "scripts/check-secrets.mjs",
];

for (const file of repositoryFiles) {
  if (/\.(?:png|jpe?g|gif|webp|ico|woff2?|ttf|mp3|ogg|mp4|pdf)$/i.test(file)) continue;
  let contents;
  try {
    contents = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const [label, pattern] of secretPatterns) {
    if (pattern.test(contents)) findings.push(`${file}: possible ${label}`);
  }
  for (const match of contents.matchAll(/\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\b/g)) {
    try {
      const payload = JSON.parse(Buffer.from(match[0].split(".")[1], "base64url").toString("utf8"));
      if (payload.role === "service_role") findings.push(`${file}: Supabase service-role JWT`);
    } catch {
      findings.push(`${file}: possible hard-coded JWT`);
    }
  }
  if (strictMode && !EXEMPT_LEGACY_PREFIXES.some((prefix) => file === prefix || file.startsWith(prefix))) {
    if (legacyOriginPattern.test(contents)) {
      findings.push(`${file}: contains forbidden legacy GitHub host reference (--strict mode)`);
    }
  }
}

if (findings.length) {
  console.error("Security / strict migration check failed:");
  for (const finding of findings) console.error(`- ${finding}`);
  process.exitCode = 1;
} else {
  console.log(
    `Secret scan passed (${repositoryFiles.length} tracked and non-ignored untracked files checked${
      strictMode ? ", strict zero-GitHub mode ON" : ""
    }).`
  );
}
