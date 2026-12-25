// Guardrails for supabase/migrations, run in CI and by `npm run lint:migrations`.
//
//  1. Every file is NNNNN_name.sql, and no number is used twice. (Two
//     branches each adding "00028" happened twice in December; whichever
//     merged second silently changed the order migrations run in.)
//  2. Migrations already on main are never edited, renamed or deleted:
//     production has run them, so a change would only exist in the repo.
//     Fix forward with a new migration instead.
//  3. A new migration sorts after the highest number on EVERY open branch
//     (origin/*), not only main. Two sessions picking the same next number
//     is how the clashes happened; the one that merged second had to renumber.
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";

const DIR = "supabase/migrations";
const problems = [];

const files = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();
const byNumber = new Map();
for (const f of files) {
  const m = /^(\d{5})_[a-z0-9_]+\.sql$/.exec(f);
  if (!m) {
    problems.push(`${f}: name it NNNNN_lower_snake_case.sql`);
    continue;
  }
  byNumber.set(m[1], [...(byNumber.get(m[1]) ?? []), f]);
}
for (const [n, names] of byNumber) {
  if (names.length > 1) problems.push(`Number ${n} is used by ${names.length} files: ${names.join(", ")}. Renumber the newer one.`);
}

// Compare with main when we can see it (CI fetches it; locally it's just there).
function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}
let base = null;
for (const ref of ["origin/main", "main"]) {
  try {
    git("rev-parse", "--verify", "--quiet", ref);
    base = ref;
    break;
  } catch {
    // try the next
  }
}
if (!base) {
  console.log("(Couldn't see main, so skipped the check that shipped migrations are unchanged.)");
} else if (git("rev-parse", base) !== git("rev-parse", "HEAD")) {
  const changed = git("diff", "--name-status", "--no-renames", base, "HEAD", "--", DIR)
    .split("\n")
    .filter(Boolean)
    .map((l) => l.split("\t"))
    .filter(([status]) => status !== "A");
  for (const [status, file] of changed) {
    const what = status === "D" ? "was deleted or renamed" : "was edited";
    problems.push(`${file} is on main and ${what}. Production has already run it: add a new migration instead.`);
  }
  // A new migration should sort after everything already on main.
  const onMain = git("ls-tree", "--name-only", base, `${DIR}/`).split("\n").filter(Boolean).map((p) => p.split("/").pop()).sort();
  const lastOnMain = onMain[onMain.length - 1];
  const added = files.filter((f) => !onMain.includes(f));
  for (const f of added) {
    if (lastOnMain && f < lastOnMain) problems.push(`${f} is new but sorts before ${lastOnMain}, which is already on main. Give it a higher number.`);
  }
}

// 3. Every open branch. Fetch first so the picture is current; if that fails
// (no network), use what the clone already knows.
try { execFileSync("git", ["fetch", "--quiet", "origin"], { stdio: "ignore", timeout: 20000 }); } catch { /* offline: use what we have */ }
let branches = [];
try { branches = git("for-each-ref", "--format=%(refname:short)", "refs/remotes/origin").split("\n").filter((b) => b && !b.endsWith("/HEAD")); } catch { /* no remotes */ }
const head = git("rev-parse", "HEAD");
const mine = new Set(files);
// Only migrations new on this branch can clash; what is already on main is
// the record of what production ran.
let mainFiles = new Set();
if (base) try { mainFiles = new Set(git("ls-tree", "--name-only", base, `${DIR}/`).split("\n").filter(Boolean).map((p) => p.split("/").pop())); } catch { /* keep empty */ }
const newHere = files.filter((f) => !mainFiles.has(f));
for (const ref of branches) {
  let theirs;
  try { theirs = git("ls-tree", "--name-only", ref, `${DIR}/`).split("\n").filter(Boolean).map((p) => p.split("/").pop()); } catch { continue; }
  if (git("rev-parse", ref) === head) continue;
  const onlyTheirs = theirs.filter((f) => !mine.has(f));
  for (const f of newHere.filter((x) => !theirs.includes(x))) {
    const n = f.slice(0, 5);
    const clash = onlyTheirs.find((t) => t.slice(0, 5) === n);
    if (clash) problems.push(`${f} uses number ${n}, which ${ref} already uses for ${clash}. Pick a number above every open branch (see the list from scripts/session-start.sh).`);
  }
}

if (problems.length) {
  console.error("Migration check failed:\n" + problems.map((p) => "  - " + p).join("\n"));
  process.exit(1);
}
console.log(`migration check passed: ${files.length} files, numbered ${files[0].slice(0, 5)} to ${files[files.length - 1].slice(0, 5)}`);
