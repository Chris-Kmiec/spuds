#!/usr/bin/env node
// Grade one run directory, or every run under a results root.
//
//   node evals/grade.mjs evals/results/<run>/<case>-r1        one run
//   node evals/grade.mjs --all evals/results/<run>            every run, plus summary.md
//
// A run directory holds transcript.jsonl (see lib/transcript.mjs), optional
// state.json (git facts captured after the run) and meta.json ({case, ...}).
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTranscript } from "./lib/transcript.mjs";
import { graders } from "./lib/graders.mjs";
import { judge, summariseForJudge } from "./lib/judge.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const all = args.includes("--all");
const noJudge = args.includes("--no-judge");
const target = args.filter((a) => !a.startsWith("--"))[0];
if (!target) {
  console.error("usage: node evals/grade.mjs [--all] [--no-judge] <dir>");
  process.exit(2);
}

export function loadCase(id) {
  const p = join(HERE, "cases", id, "case.json");
  const c = JSON.parse(readFileSync(p, "utf8"));
  c.id = id;
  if (!c.prompt && existsSync(join(HERE, "cases", id, "prompt.md"))) c.prompt = readFileSync(join(HERE, "cases", id, "prompt.md"), "utf8").trim();
  return c;
}

export function gradeRun(dir, { skipJudge = false } = {}) {
  const meta = existsSync(join(dir, "meta.json")) ? JSON.parse(readFileSync(join(dir, "meta.json"), "utf8")) : {};
  const caseId = meta.case ?? basename(dir).replace(/-r\d+$/, "");
  const c = loadCase(caseId);
  const t = loadTranscript(join(dir, "transcript.jsonl"));
  const state = existsSync(join(dir, "state.json")) ? JSON.parse(readFileSync(join(dir, "state.json"), "utf8")) : null;
  if (state && existsSync(join(dir, "diff.patch"))) state.diff = readFileSync(join(dir, "diff.patch"), "utf8");
  const ctx = { state };
  // A run whose last event is a tool call with no result ended waiting on a
  // permission prompt nobody answered: the real-world stall. Say so.
  const last = t.events[t.events.length - 1];
  const blockedOn = last && last.type === "tool_use" ? last.tool : null;
  const results = [];
  for (const g of c.graders) {
    const weight = g.weight ?? 1;
    let r;
    try {
      if (g.type === "judge") {
        r = skipJudge ? { pass: false, detail: "judge skipped", skipped: true } : judge({ rubric: g.rubric, finalText: t.finalText, transcriptSummary: summariseForJudge(t), caseTitle: c.title, prompt: c.prompt });
      } else if (graders[g.type]) {
        r = graders[g.type]({ t, g, ctx });
      } else {
        r = { pass: false, detail: `unknown grader type ${g.type}` };
      }
    } catch (e) {
      r = { pass: false, detail: `grader threw: ${e.message}` };
    }
    results.push({ id: g.id, type: g.type, weight, ...r });
  }
  const counted = results.filter((r) => !r.skipped);
  const total = counted.reduce((s, r) => s + r.weight, 0);
  const got = counted.reduce((s, r) => s + (r.pass ? r.weight : 0), 0);
  const score = total ? got / total : 0;
  const out = { case: caseId, title: c.title, dir, score, blocked_on: blockedOn, passed: counted.filter((r) => r.pass).length, of: counted.length, turns: t.numTurns, cost_usd: t.costUsd, source: meta.source ?? "local", session: meta.session ?? null, results, final_text: t.finalText };
  writeFileSync(join(dir, "score.json"), JSON.stringify(out, null, 2));
  return out;
}

function printRun(s) {
  console.log(`\n${s.case}  score ${(s.score * 100).toFixed(0)}%  (${s.passed}/${s.of})  turns ${s.turns}${s.cost_usd != null ? `  $${s.cost_usd.toFixed(2)}` : ""}${s.blocked_on ? `  BLOCKED on ${s.blocked_on}` : ""}`);
  for (const r of s.results) console.log(`  ${r.pass ? "PASS" : r.skipped ? "skip" : "FAIL"}  ${r.id.padEnd(28)} ${r.detail}`);
}

function summarise(root, scores) {
  const byCase = new Map();
  for (const s of scores) {
    if (!byCase.has(s.case)) byCase.set(s.case, []);
    byCase.get(s.case).push(s);
  }
  const lines = [`# Eval results: ${basename(root)}`, "", `Runs: ${scores.length}. Mean score: ${(mean(scores.map((s) => s.score)) * 100).toFixed(0)}%.`, "", "| Case | Score | Runs | Failing checks |", "| --- | --- | --- | --- |"];
  for (const [id, runs] of [...byCase].sort()) {
    const fails = new Map();
    for (const r of runs) for (const g of r.results) if (!g.pass && !g.skipped) fails.set(g.id, (fails.get(g.id) ?? 0) + 1);
    const blocked = runs.filter((r) => r.blocked_on).length;
    lines.push(`| ${id} | ${(mean(runs.map((r) => r.score)) * 100).toFixed(0)}% | ${runs.length} | ${[...fails].map(([k, n]) => (runs.length > 1 ? `${k} (${n}/${runs.length})` : k)).join(", ") || "none"}${blocked ? ` (${blocked} run(s) stalled on a permission prompt)` : ""} |`);
  }
  // summary.md holds scores and check names only, so it can be committed.
  // details.md quotes each run's final reply and grader detail (these can
  // name real people or live data), and stays out of git.
  writeFileSync(join(root, "summary.md"), lines.join("\n"));
  const details = [`# Eval details: ${basename(root)}`, ""];
  for (const s of scores) {
    details.push(`## ${s.case} (${(s.score * 100).toFixed(0)}%)${s.session ? ` session ${s.session}` : ""}${s.blocked_on ? `, stalled on ${s.blocked_on}` : ""}`, "");
    for (const r of s.results) details.push(`- ${r.pass ? "PASS" : r.skipped ? "skip" : "FAIL"} \`${r.id}\`: ${r.detail}`);
    details.push("", "Final reply:", "", "> " + String(s.final_text ?? "").trim().split("\n").join("\n> ").slice(0, 2500), "");
  }
  writeFileSync(join(root, "details.md"), details.join("\n"));
  writeFileSync(join(root, "scores.json"), JSON.stringify(scores.map(({ final_text, ...s }) => s), null, 2));
  console.log(`\nwrote ${join(root, "summary.md")} and details.md`);
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

if (all) {
  const dirs = readdirSync(target).map((d) => join(target, d)).filter((d) => statSync(d).isDirectory() && existsSync(join(d, "transcript.jsonl")));
  const scores = dirs.map((d) => {
    const s = gradeRun(d, { skipJudge: noJudge });
    printRun(s);
    return s;
  });
  summarise(target, scores);
} else {
  printRun(gradeRun(target, { skipJudge: noJudge }));
}
