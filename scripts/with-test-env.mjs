// Runs a command with the local test database's public URL and anon key
// (from .env.test.local), e.g. `node scripts/with-test-env.mjs next build`.
// The service-role key is deliberately not passed on to the app.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const env = { ...process.env };
try {
  for (const line of readFileSync(".env.test.local", "utf8").split("\n")) {
    const m = /^(NEXT_PUBLIC_[A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) env[m[1]] = m[2];
  }
} catch {
  console.error("No .env.test.local. Run `npm run db:start` first.");
  process.exit(1);
}
const [cmd, ...args] = process.argv.slice(2);
const result = spawnSync(cmd, args, { stdio: "inherit", env, shell: process.platform === "win32" });
process.exit(result.status ?? 1);
