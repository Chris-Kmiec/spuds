// `npm run db:start`: bring the local Supabase stack up and write
// .env.test.local, whatever state things were left in. Safe to run again.
//
// It exists because starting by hand kept costing minutes:
//   * already running: `supabase start` is skipped (about 1 s, not 15)
//   * "container is not ready: starting": a race right after Docker comes
//     up. Waits and retries, where the old one-liner failed and had to be
//     rerun by hand
//   * in a Claude cloud session the Docker daemon dies whenever the
//     machine restarts and leaves a stale pid file behind. Clears it and
//     starts the daemon. On your own machine it only tells you to start
//     Docker.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, openSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SKIP = "studio,imgproxy,mailpit,logflare,vector,edge-runtime,supavisor,postgres-meta";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const quiet = (cmd, args) => spawnSync(cmd, args, { stdio: "ignore" }).status === 0;
const started = Date.now();
const took = () => `${Math.round((Date.now() - started) / 1000)}s`;

function stackIsUp() {
  try {
    const s = JSON.parse(
      execFileSync("supabase", ["status", "-o", "json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }),
    );
    return Boolean(s.API_URL && s.DB_URL && s.ANON_KEY);
  } catch {
    return false;
  }
}

async function docker() {
  if (quiet("docker", ["info"])) return;
  const cloud = Boolean(process.env.CLAUDE_CODE_SESSION_ID) && process.getuid?.() === 0;
  if (!cloud || !quiet("sh", ["-c", "command -v dockerd"])) {
    console.error("Docker isn't running. Start Docker, then run `npm run db:start` again.");
    process.exit(1);
  }
  console.log("Docker daemon is down (the machine restarted). Starting it.");
  if (existsSync("/var/run/docker.pid")) rmSync("/var/run/docker.pid", { force: true });
  const log = join(tmpdir(), "spuds-dockerd.log");
  const out = openSync(log, "a");
  spawn("dockerd", [], { detached: true, stdio: ["ignore", out, out] }).unref();
  for (let i = 0; i < 60; i++) {
    if (quiet("docker", ["info"])) return;
    await sleep(500);
  }
  console.error(`Docker didn't come up in 30 s. Its log is at ${log}`);
  process.exit(1);
}

if (!quiet("sh", ["-c", "command -v supabase"])) {
  console.error("The Supabase CLI isn't on PATH. Install version 2.122.1 (see HANDOFF.md, \"The test database\").");
  process.exit(1);
}

await docker();

if (stackIsUp()) {
  console.log("Local Supabase is already running.");
} else {
  let ok = false;
  for (let attempt = 1; attempt <= 4 && !ok; attempt++) {
    const r = spawnSync("supabase", ["start", "-x", SKIP], { encoding: "utf8" });
    // "not ready: starting" exits non-zero while the database is still
    // coming up; a moment later the same stack is fine.
    for (let i = 0; i < 20 && !ok; i++) {
      ok = stackIsUp();
      if (!ok) await sleep(1000);
    }
    if (!ok && attempt === 4) {
      console.error((r.stderr || r.stdout || "").trim().split("\n").slice(-15).join("\n"));
      console.error("Local Supabase didn't start. `supabase stop` and try again, or see the output above.");
      process.exit(1);
    }
  }
  console.log(`Local Supabase started (${took()}).`);
}

const env = spawnSync("node", ["scripts/test-db-env.mjs", ...process.argv.slice(2)], { stdio: "inherit" });
process.exit(env.status ?? 1);
