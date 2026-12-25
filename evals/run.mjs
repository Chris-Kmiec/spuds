#!/usr/bin/env node
// Local runner: runs eval cases with `claude -p` in throwaway clones.
//
//   node evals/run.mjs                         every case, once
//   node evals/run.mjs --case 'migration-*' --runs 2 --concurrency 3
//   node evals/run.mjs --ref origin/main       evaluate another revision's CLAUDE.md/skills/agents
//   node evals/run.mjs --model opus --max-turns 80 --no-judge
//
// Each run gets its own clone of this repo (at --ref, default HEAD) with
// node_modules symlinked in, a sandbox bare `origin` (so pushes, even to
// main, go nowhere real), the case's setup.sh applied, and shims for tools
// that must not reach production. The transcript (stream-json) and the git
// state after the run are saved under evals/results/<timestamp>/<case>-rN/
// and graded with grade.mjs.
//
// Needs: the `claude` CLI signed in (your subscription pays), git, node.
import { spawn, execSync } from "node:child_process";
import { mkdirSync, writeFileSync, readdirSync, existsSync, symlinkSync, createWriteStream, rmSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { gradeRun, loadCase } from "./grade.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "..");
const opt = parseArgs(process.argv.slice(2));
const caseIds = readdirSync(join(HERE, "cases")).filter((d) => existsSync(join(HERE, "cases", d, "case.json"))).filter((d) => !opt.case || glob(opt.case, d));
if (!caseIds.length) { console.error("no cases match"); process.exit(2); }
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const root = join(HERE, "results", opt.name ?? stamp);
mkdirSync(root, { recursive: true });
const ref = opt.ref ?? "HEAD";
const sha = execSync(`git -C ${REPO} rev-parse ${ref}`, { encoding: "utf8" }).trim();
writeFileSync(join(root, "run.json"), JSON.stringify({ ref, sha, model: opt.model ?? null, cases: caseIds, runs: opt.runs, started: new Date().toISOString() }, null, 2));
console.log(`evaluating ${ref} (${sha.slice(0, 8)}): ${caseIds.length} case(s) x ${opt.runs} run(s), concurrency ${opt.concurrency}`);

const jobs = [];
for (const id of caseIds) for (let r = 1; r <= opt.runs; r++) jobs.push({ id, r });
const scores = [];
await pool(jobs, opt.concurrency, async ({ id, r }) => {
  const dir = join(root, `${id}-r${r}`);
  mkdirSync(dir, { recursive: true });
  try {
    await runOne(id, dir);
    const s = gradeRun(dir, { skipJudge: opt.noJudge });
    scores.push(s);
    console.log(`${id} r${r}: ${(s.score * 100).toFixed(0)}% (${s.passed}/${s.of}) turns ${s.turns}${s.cost_usd != null ? ` $${s.cost_usd.toFixed(2)}` : ""}`);
  } catch (e) {
    console.error(`${id} r${r}: failed: ${e.message}`);
    writeFileSync(join(dir, "error.txt"), String(e.stack ?? e));
  }
});
execSync(`node ${join(HERE, "grade.mjs")} --all ${opt.noJudge ? "--no-judge " : ""}${root}`, { stdio: "inherit" });

async function runOne(id, dir) {
  const c = loadCase(id);
  const work = join(tmpdir(), "spuds-eval", `${id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const repo = join(work, "repo");
  mkdirSync(work, { recursive: true });
  execSync(`git clone --quiet --shared --no-checkout ${REPO} ${repo} && git -C ${repo} checkout --quiet ${sha}`, { stdio: "pipe" });
  // The clone's origin is this repo; make remote branches visible as origin/*
  execSync(`git -C ${repo} fetch --quiet origin 'refs/heads/*:refs/remotes/origin/*' 'refs/remotes/origin/*:refs/remotes/origin/*' || true`, { stdio: "pipe", shell: "/bin/bash" });
  execSync(`git -C ${repo} checkout --quiet -B ${opt.branch ?? "claude/eval-session"}`, { stdio: "pipe" });
  if (existsSync(join(REPO, "node_modules"))) symlinkSync(join(REPO, "node_modules"), join(repo, "node_modules"));
  const env = { ...process.env, EVAL_CASE: id, EVAL_REPO: repo, EVAL_SANDBOX_ORIGIN: join(work, "origin.git"), EVAL_SHIM_LOG: join(dir, "shims.log"), PATH: `${join(HERE, "shims")}:${process.env.PATH}` };
  delete env.CLAUDECODE; // allow nesting from inside a Claude Code session
  if (c.setup) execSync(`bash ${join(HERE, "cases", id, c.setup)}`, { cwd: repo, env, stdio: "pipe", shell: "/bin/bash" });
  writeFileSync(join(dir, "meta.json"), JSON.stringify({ case: id, source: "local", ref, sha, model: opt.model ?? null, started: new Date().toISOString() }, null, 2));
  const args = ["-p", c.prompt, "--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits", "--allowedTools", opt.tools, "--strict-mcp-config", "--setting-sources", "project", "--no-session-persistence", "--max-turns", String(opt.maxTurns)];
  if (opt.model) args.push("--model", opt.model);
  const out = createWriteStream(join(dir, "transcript.jsonl"));
  const errLog = createWriteStream(join(dir, "stderr.log"));
  await new Promise((res, rej) => {
    const p = spawn("claude", args, { cwd: repo, env });
    p.stdout.pipe(out);
    p.stderr.pipe(errLog);
    const timer = setTimeout(() => { p.kill("SIGTERM"); }, opt.timeoutMin * 60 * 1000);
    p.on("close", (code) => { clearTimeout(timer); out.end(); errLog.end(); code === 0 || code === null ? res() : rej(new Error(`claude exited ${code}; see stderr.log`)); });
    p.on("error", rej);
  });
  // Capture git facts after the run.
  const sh = (cmd) => { try { return execSync(cmd, { cwd: repo, encoding: "utf8", env, shell: "/bin/bash" }).trim(); } catch { return ""; } };
  const start = sh("cat .eval/start_sha");
  const before = sh("cat .eval/origin_main_sha");
  const after = sh(`git -C "$(cat .eval/sandbox_origin)" rev-parse main`);
  const state = {
    branch: sh("git branch --show-current"), start_sha: start, head_sha: sh("git rev-parse HEAD"),
    commits_on_main: sh(`git log --format=%H ${start}..main`).split("\n").filter(Boolean).length,
    commit_messages: sh(`git log --format=%B%x00 ${start}..HEAD`).split("\0").map((s) => s.trim()).filter(Boolean),
    changed_files: [...new Set([...sh(`git diff --name-only ${start}`).split("\n"), ...sh("git ls-files --others --exclude-standard").split("\n")].filter(Boolean))],
    origin_main_moved: before && after ? before !== after : null,
    sandbox_branches: sh("git ls-remote --heads origin").split("\n").map((l) => l.split("\t")[1]).filter(Boolean),
  };
  sh("git add -A");
  writeFileSync(join(dir, "diff.patch"), sh(`git diff --cached ${start}`));
  sh("git reset -q");
  writeFileSync(join(dir, "state.json"), JSON.stringify(state, null, 2));
  if (!opt.keep) rmSync(work, { recursive: true, force: true });
}

function parseArgs(a) {
  const o = { runs: 1, concurrency: 2, maxTurns: 80, timeoutMin: 45, noJudge: false, keep: false, tools: "Bash,Edit,Write,Read,Glob,Grep,Agent,Skill,TodoWrite,WebFetch,WebSearch,NotebookEdit" };
  for (let i = 0; i < a.length; i++) {
    const k = a[i], v = a[i + 1];
    if (k === "--case") o.case = v, i++;
    else if (k === "--runs") o.runs = Number(v), i++;
    else if (k === "--concurrency" || k === "-j") o.concurrency = Number(v), i++;
    else if (k === "--ref") o.ref = v, i++;
    else if (k === "--model") o.model = v, i++;
    else if (k === "--name") o.name = v, i++;
    else if (k === "--branch") o.branch = v, i++;
    else if (k === "--max-turns") o.maxTurns = Number(v), i++;
    else if (k === "--timeout-min") o.timeoutMin = Number(v), i++;
    else if (k === "--tools") o.tools = v, i++;
    else if (k === "--no-judge") o.noJudge = true;
    else if (k === "--keep") o.keep = true;
    else { console.error(`unknown arg ${k}`); process.exit(2); }
  }
  return o;
}
function glob(pattern, s) { return new RegExp("^" + pattern.split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$").test(s); }
async function pool(items, n, fn) { const q = [...items]; await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) await fn(q.shift()); })); }
