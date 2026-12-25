// Waits for a commit's GitHub checks (and, on main, its Vercel production
// deployment) and says how it went. One command, where the wait used to be
// hand-written loops with fixed sleeps that kept waiting after everything
// had finished.
//
//   node scripts/watch-ship.mjs              the current commit
//   node scripts/watch-ship.mjs <sha>        another commit
//   node scripts/watch-ship.mjs --main       also wait for the production
//                                            deployment and "E2E against production"
//   --timeout=25                             minutes to wait (default 25)
//
// Exits 0 when everything passed (skipped counts as passed), 1 when
// something failed, 2 when it gave up waiting. Needs the `gh` CLI.
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
const main = args.includes("--main");
const minutes = Number(args.find((a) => a.startsWith("--timeout="))?.split("=")[1] ?? 25);
const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
const sha = git("rev-parse", args.find((a) => !a.startsWith("--")) ?? "HEAD");
const repo =
  process.env.GITHUB_REPOSITORY ??
  /([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(git("remote", "get-url", "origin"))?.[1];
if (!repo) {
  console.error("Couldn't work out the GitHub repository from the origin remote.");
  process.exit(2);
}

function gh(path) {
  try {
    return JSON.parse(
      execFileSync("gh", ["api", path], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
    );
  } catch {
    return null; // a blip: try again on the next round
  }
}

function checks() {
  const runs = gh(`repos/${repo}/commits/${sha}/check-runs?per_page=100`)?.check_runs;
  if (!runs) return null;
  // The newest run of each name: a rerun replaces the one before it.
  const latest = new Map();
  for (const r of runs.filter((r) => r.app?.slug === "github-actions")) {
    const seen = latest.get(r.name);
    if (!seen || r.id > seen.id) latest.set(r.name, r);
  }
  return [...latest.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function deployment() {
  const d = gh(`repos/${repo}/deployments?sha=${sha}&environment=Production&per_page=1`)?.[0];
  if (!d) {
    // A docs-only push is skipped by Vercel's Ignored Build Step: there is
    // no deployment, only a commit status that says so.
    const vercel = gh(`repos/${repo}/commits/${sha}/status`)?.statuses?.find((x) => x.context === "Vercel");
    return /Ignored Build Step/i.test(vercel?.description ?? "") ? "skipped" : null;
  }
  return gh(`repos/${repo}/deployments/${d.id}/statuses?per_page=1`)?.[0]?.state ?? "pending";
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const start = Date.now();
const elapsed = () => Math.round((Date.now() - start) / 1000);
const good = new Set(["success", "skipped", "neutral"]);
let quiet = 0;
let last = "";

console.log(`Watching ${sha.slice(0, 7)} on ${repo}${main ? " (checks, production deployment)" : " (checks)"}`);
for (;;) {
  const list = checks();
  const deploy = main ? deployment() : "n/a";
  if (list) {
    const pending = list.filter((r) => r.status !== "completed");
    const names = new Set(list.map((r) => r.name));
    // Jobs that wait on another job only appear once it finishes, so "all
    // complete" has to hold twice in a row, and on main the production
    // check has to have shown up.
    const expected = names.has("Lint, test, build") && (!main || names.has("E2E against production"));
    const deployDone = !main || ["success", "skipped", "failure", "error", "inactive"].includes(deploy);
    const line = `${list.length - pending.length}/${list.length} checks done${main ? `, deployment ${deploy ?? "not created yet"}` : ""}`;
    if (line !== last) console.log(`[${elapsed()}s] ${line}`);
    last = line;
    quiet = pending.length === 0 && expected ? quiet + 1 : 0;
    const failed = list.filter((r) => r.status === "completed" && !good.has(r.conclusion));
    if (failed.length || (main && ["failure", "error"].includes(deploy)) || (quiet >= 2 && deployDone)) {
      for (const r of list) console.log(`  ${r.conclusion ?? r.status}: ${r.name}`);
      if (main) console.log(`  ${deploy}: Vercel production deployment`);
      const ok = !failed.length && (!main || deploy === "success" || deploy === "skipped");
      console.log(ok ? `All passed in ${elapsed()}s.` : `Something failed after ${elapsed()}s.`);
      process.exit(ok ? 0 : 1);
    }
  }
  if (elapsed() > minutes * 60) {
    console.log(`Gave up after ${minutes} minutes. Still waiting on: ${last}`);
    process.exit(2);
  }
  await sleep(10_000);
}
