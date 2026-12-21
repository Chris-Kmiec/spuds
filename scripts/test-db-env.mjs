// Reads the keys of the local Supabase stack (`supabase start`) and hands
// them to the app and the tests:
//   - writes .env.test.local (git-ignored) for `npm run test:db`
//   - with --app, also prints the lines the app needs in .env.local
//   - in GitHub Actions, exports them to later steps
// Nothing here is a real secret: a local stack always uses Supabase's
// published demo keys. They are still never committed.
import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";

let status;
try {
  status = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  );
} catch (err) {
  console.error(
    "Couldn't read the local Supabase stack. Is it running? Start it with `npm run db:start`.",
  );
  console.error(String(err.stderr ?? err.message).trim());
  process.exit(1);
}

const url = status.API_URL;
const anon = status.ANON_KEY;
const service = status.SERVICE_ROLE_KEY;
if (!url || !anon || !service) {
  console.error("`supabase status` didn't return an API URL and keys.");
  process.exit(1);
}

const host = new URL(url).hostname;
if (host !== "127.0.0.1" && host !== "localhost") {
  console.error(`Refusing to use ${url}: tests only run against a local stack.`);
  process.exit(1);
}

const app = {
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
};
// Deliberately not named SUPABASE_SERVICE_ROLE_KEY: the app under test
// should never pick this up. Only test setup uses it.
// The direct database URL is for tests that read Postgres's own catalog
// ("does every table have row-level security?").
const all = {
  ...app,
  TEST_SUPABASE_SERVICE_ROLE_KEY: service,
  TEST_DB_URL: status.DB_URL,
};

const lines = (vars) =>
  Object.entries(vars)
    .map(([k, v]) => `${k}=${v}`)
    .join("\n") + "\n";

writeFileSync(".env.test.local", lines(all));
console.log(`Wrote .env.test.local for ${url}`);

if (process.env.GITHUB_ENV) {
  for (const v of Object.values(all)) console.log(`::add-mask::${v}`);
  appendFileSync(process.env.GITHUB_ENV, lines(all));
}

if (process.argv.includes("--app")) {
  console.log("\nTo run the app against this database, put these in .env.local:\n");
  console.log(lines(app));
}
