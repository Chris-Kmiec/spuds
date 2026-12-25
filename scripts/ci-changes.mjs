// Decides whether a push changed anything the heavy CI jobs could catch.
//
// "Docs only" means every changed file is a note for people or for Claude:
// root-level *.md (HANDOFF, DESIGN, CLAUDE, README), docs/**, .claude/**.
// docs/legal/** is NOT docs: those files are built into the site's legal
// pages and read by the unit tests.
//
// What it compares:
//   * a push to main: what this push added (before..after)
//   * a push to any other branch: the whole branch against main, so a
//     docs commit on top of untested code never hides that code
//   * a pull request: the pull request's base
// Anything it can't work out counts as code, so the full suite runs.
//
//   node scripts/ci-changes.mjs            prints code=true|false (and writes $GITHUB_OUTPUT)
//   node scripts/ci-changes.mjs --self-test
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function isDoc(file) {
  if (file.startsWith("docs/legal/")) return false;
  if (file.startsWith("docs/") || file.startsWith(".claude/")) return true;
  return /^[^/]+\.md$/.test(file);
}

export function isDocsOnly(files) {
  return files.length > 0 && files.every(isDoc);
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}

function isCommit(sha) {
  if (!sha || /^0+$/.test(sha)) return false;
  try {
    git("cat-file", "-e", `${sha}^{commit}`);
    return true;
  } catch {
    return false;
  }
}

function base(env) {
  if (env.GITHUB_EVENT_NAME === "pull_request") return env.PR_BASE_SHA;
  if (env.GITHUB_REF === "refs/heads/main") {
    // A rewritten main (before is gone, or not an ancestor) runs everything.
    if (!isCommit(env.PUSH_BEFORE)) return null;
    try {
      git("merge-base", "--is-ancestor", env.PUSH_BEFORE, "HEAD");
    } catch {
      return null;
    }
    return env.PUSH_BEFORE;
  }
  return git("merge-base", "origin/main", "HEAD");
}

function selfTest() {
  const cases = [
    [["HANDOFF.md"], true],
    [["CLAUDE.md", "docs/PRODUCT.md", ".claude/skills/verify/SKILL.md"], true],
    [["docs/design/live-mode.md", "docs/design/shot.png"], true],
    [["docs/legal/terms.md"], false],
    [["HANDOFF.md", "docs/legal/privacy.md"], false],
    [["HANDOFF.md", "src/app/page.tsx"], false],
    [["src/notes.md"], false],
    [["supabase/migrations/00049_x.sql"], false],
    [[".github/workflows/ci.yml"], false],
    [["package.json"], false],
    [["scripts/ci-changes.mjs"], false],
    [[], false],
  ];
  for (const [files, want] of cases) {
    if (isDocsOnly(files) !== want) {
      console.error(`self-test failed: ${JSON.stringify(files)} should be docs-only=${want}`);
      process.exit(1);
    }
  }
  console.log(`ci-changes self-test passed: ${cases.length} cases`);
}

// Only when run directly; scripts/vercel-ignore.mjs imports the rule.
const direct = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (!direct) {
  // imported: nothing to do
} else if (process.argv.includes("--self-test")) {
  selfTest();
} else {
  let code = true;
  let files = [];
  try {
    const from = base(process.env);
    if (from && isCommit(from)) {
      files = git("diff", "--name-only", from, "HEAD").split("\n").filter(Boolean);
      code = !isDocsOnly(files);
    }
  } catch {
    code = true;
  }
  console.log(files.length ? `Changed files:\n  ${files.join("\n  ")}` : "Couldn't list the changed files.");
  console.log(code ? "Code changed: running everything." : "Docs only: skipping the database and browser jobs.");
  console.log(`code=${code}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `code=${code}\n`);
}
