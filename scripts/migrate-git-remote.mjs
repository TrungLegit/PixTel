import { execFileSync, spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const keepLegacy = args.includes("--keep-legacy");
const dryRun = args.includes("--dry-run");
const newRemote = args.find((a) => !a.startsWith("-")) || process.env.NEW_GIT_REMOTE || "https://gitlab.com/pixtel/pixtel.git";

function git(cmdArgs, allowFail = false) {
  const res = spawnSync("git", cmdArgs, { stdio: "inherit" });
  if (res.status !== 0 && !allowFail) {
    throw new Error(`git ${cmdArgs.join(" ")} exited with code ${res.status ?? 1}`);
  }
  return res.status === 0;
}

const currentOrigin = (() => {
  try {
    return execFileSync("git", ["remote", "get-url", "origin"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
})();

console.log(`Current origin: ${currentOrigin || "(none)"}`);
console.log(`Target new remote: ${newRemote}`);

if (dryRun) {
  console.log("[DRY-RUN] Would update `origin` and push all branches + tags to new independent Git forge.");
  process.exit(0);
}

if (currentOrigin) {
  if (keepLegacy && currentOrigin !== newRemote) {
    git(["remote", "remove", "legacy-origin"], true);
    git(["remote", "rename", "origin", "legacy-origin"]);
    git(["remote", "add", "origin", newRemote]);
  } else {
    git(["remote", "set-url", "origin", newRemote]);
  }
} else {
  git(["remote", "add", "origin", newRemote]);
}

git(["push", "-u", "origin", "--all"]);
git(["push", "origin", "--tags"]);
console.log(`\n✓ Migrated repository & full history to ${newRemote}`);
