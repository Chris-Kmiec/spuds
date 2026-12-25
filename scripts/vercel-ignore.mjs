// Vercel's "Ignored Build Step" (vercel.json, ignoreCommand). Vercel runs
// it before every build: exit 0 means "skip this deployment", exit 1
// means "build".
//
// It skips only when it can prove that nothing but notes changed since
// the last deployment that succeeded for this branch (VERCEL_GIT_PREVIOUS_SHA),
// using the same rule as CI (scripts/ci-changes.mjs: root *.md, docs/
// except docs/legal/, .claude/). No previous deployment, a commit it
// can't find in Vercel's shallow clone, any error: it builds.
import { execFileSync } from "node:child_process";
import { isDocsOnly } from "./ci-changes.mjs";

const BUILD = 1;
const SKIP = 0;

function decide() {
  const previous = process.env.VERCEL_GIT_PREVIOUS_SHA;
  if (!previous) return [BUILD, "no earlier deployment to compare with"];
  let files;
  try {
    const git = (...a) =>
      execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    git("cat-file", "-e", `${previous}^{commit}`);
    git("merge-base", "--is-ancestor", previous, "HEAD");
    files = git("diff", "--name-only", previous, "HEAD").split("\n").filter(Boolean);
  } catch {
    return [BUILD, `can't compare with ${previous.slice(0, 7)}`];
  }
  if (isDocsOnly(files)) return [SKIP, `only notes changed: ${files.join(", ")}`];
  return [BUILD, `${files.length} file(s) changed, not all notes`];
}

const [code, why] = decide();
console.log(`${code === SKIP ? "Skipping this deployment" : "Building"}: ${why}`);
process.exit(code);
