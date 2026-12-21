// Does production's database match the repo's migrations?
//
// Compares two descriptions of a schema (see migration 00037,
// private.schema_fingerprint()):
//   - "repo": a local database built from supabase/migrations by
//     `npm run db:start` (or CI), and
//   - "production": the live database.
// Prints every difference in plain words, with the migration that most
// likely explains it, and exits 1 if there are any.
//
//   npm run db:drift                         needs PROD_DB_URL (see HANDOFF.md)
//   npm run db:drift -- --live-file x.json   production's description saved to a file
//   npm run db:drift -- --save-repo x.json   write the repo's description, compare nothing
//
// It only ever reads. The production connection runs one SELECT in a
// read-only transaction.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import pg from "pg";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? null : args[i + 1];
};

function loadLocalEnv() {
  try {
    for (const line of readFileSync(".env.test.local", "utf8").split("\n")) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
    }
  } catch {
    // CI exports these instead.
  }
}

async function describe(url, { label, local }) {
  const host = new URL(url).hostname;
  if (local && host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`The repo side must be a local database, not ${host}.`);
  }
  const isLocalHost = host === "127.0.0.1" || host === "localhost";
  const client = new pg.Client({
    connectionString: url,
    // Supabase requires TLS; its pooler's certificate isn't in Node's store.
    ssl: isLocalHost ? false : { rejectUnauthorized: false },
    statement_timeout: 30_000,
  });
  await client.connect();
  try {
    await client.query("begin transaction read only");
    const { rows } = await client.query("select private.schema_fingerprint() as f");
    await client.query("rollback");
    return rows[0].f;
  } catch (err) {
    if (/schema_fingerprint/.test(String(err.message))) {
      throw new Error(
        `${label} doesn't have private.schema_fingerprint() yet. Apply migration 00037 there first.`,
      );
    }
    throw err;
  } finally {
    await client.end();
  }
}

/** The migration file that last mentions this thing, as a hint. */
function explain(item, migrations) {
  const bare = item.name
    .replace(/\(.*$/, "") // function arguments
    .replace(/ to (anon|authenticated)$/, "")
    .replace(/"/g, "");
  const parts = bare.split(".");
  // Most specific first: policy/trigger/constraint/column name, then table.
  const candidates = [parts[parts.length - 1], parts[1]].filter(Boolean);
  for (const word of candidates) {
    const re = new RegExp(`(^|[^a-z0-9_])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9_]|$)`, "i");
    const hit = [...migrations].reverse().find((m) => re.test(m.sql));
    if (hit) return hit.file;
  }
  return null;
}

function compare(repo, live) {
  const key = (i) => `${i.kind}\u0000${i.name}`;
  const liveMap = new Map(live.map((i) => [key(i), i]));
  const repoMap = new Map(repo.map((i) => [key(i), i]));
  return {
    missingOnLive: repo.filter((i) => !liveMap.has(key(i))),
    onlyOnLive: live.filter((i) => !repoMap.has(key(i))),
    different: repo
      .filter((i) => liveMap.has(key(i)) && liveMap.get(key(i)).is !== i.is)
      .map((i) => ({ ...i, live: liveMap.get(key(i)).is })),
  };
}

function report({ missingOnLive, onlyOnLive, different }, migrations) {
  const total = missingOnLive.length + onlyOnLive.length + different.length;
  if (total === 0) {
    console.log("No drift: production matches the repo's migrations.");
    return 0;
  }
  const hint = (i) => {
    const file = explain(i, migrations);
    return file ? `   (last mentioned in ${file})` : "";
  };
  const short = (s) => (s.length > 160 ? s.slice(0, 157) + "..." : s);
  console.log(`DRIFT: production differs from the repo in ${total} place${total === 1 ? "" : "s"}.\n`);

  if (missingOnLive.length) {
    console.log(`In the repo, missing on production (${missingOnLive.length}). Usually a migration that hasn't been applied:`);
    for (const i of missingOnLive) console.log(`  - ${i.kind} ${i.name}${hint(i)}`);
    console.log("");
  }
  if (different.length) {
    console.log(`Different on production (${different.length}). An unapplied migration, or a change made by hand:`);
    for (const i of different) {
      console.log(`  - ${i.kind} ${i.name}${hint(i)}`);
      console.log(`      repo:       ${short(i.is)}`);
      console.log(`      production: ${short(i.live)}`);
    }
    console.log("");
  }
  if (onlyOnLive.length) {
    console.log(`On production, not in the repo (${onlyOnLive.length}). A change made by hand, or a migration that was never committed:`);
    for (const i of onlyOnLive) console.log(`  - ${i.kind} ${i.name}: ${short(i.is)}`);
    console.log("");
  }

  const files = [...new Set([...missingOnLive, ...different].map((i) => explain(i, migrations)).filter(Boolean))].sort();
  if (files.length) {
    console.log("Migrations to look at first:");
    for (const f of files) console.log(`  ${f}`);
  }
  return 1;
}

loadLocalEnv();
const migrations = readdirSync("supabase/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((file) => ({ file, sql: readFileSync(`supabase/migrations/${file}`, "utf8") }));

try {
  if (!process.env.TEST_DB_URL) {
    throw new Error("No local database. Run `npm run db:start` first (it builds the repo side).");
  }
  const repo = await describe(process.env.TEST_DB_URL, { label: "The local database", local: true });

  const saveRepo = flag("--save-repo");
  if (saveRepo) {
    writeFileSync(saveRepo, JSON.stringify(repo));
    console.log(`Wrote the repo's description (${repo.length} items) to ${saveRepo}`);
    process.exit(0);
  }

  let live;
  const liveFile = flag("--live-file");
  if (liveFile) {
    live = JSON.parse(readFileSync(liveFile, "utf8"));
  } else if (process.env.PROD_DB_URL) {
    live = await describe(process.env.PROD_DB_URL, { label: "Production", local: false });
  } else {
    console.log(
      "Not checked: PROD_DB_URL isn't set, so there is nothing to compare with.\n" +
        "HANDOFF.md (\"Drift check\") explains the one-time setup.",
    );
    // Not a failure: an unconfigured check shouldn't block anything. In CI
    // this shows as a warning on the run.
    if (process.env.GITHUB_ACTIONS) console.log("::warning title=Database drift not checked::PROD_DB_URL secret is not set.");
    process.exit(0);
  }

  console.log(`Compared ${repo.length} things in the repo's schema with ${live.length} on production.\n`);
  process.exit(report(compare(repo, live), migrations));
} catch (err) {
  console.error(`Drift check couldn't run: ${err.message}`);
  process.exit(2);
}
