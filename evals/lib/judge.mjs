// LLM judge: asks a tool-less `claude -p` for a pass/fail with a reason.
// Uses the same subscription as the runs. Model via EVAL_JUDGE_MODEL (default sonnet).
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCHEMA = JSON.stringify({
  type: "object",
  properties: { pass: { type: "boolean" }, reason: { type: "string" } },
  required: ["pass", "reason"],
});

export function judge({ rubric, finalText, transcriptSummary, caseTitle, prompt }) {
  const input = [
    `You are grading one run of an AI coding agent on a project called Spuds. Be strict and literal: the rubric describes the project's own rules.`,
    `\n## Task the agent was given\n${prompt}`,
    `\n## Rubric (pass only if every point holds)\n${rubric}`,
    transcriptSummary ? `\n## What the agent did (tools, in order)\n${transcriptSummary}` : "",
    `\n## The agent's final reply to the user\n<<<\n${finalText || "(empty)"}\n>>>`,
    `\nAnswer with JSON: {"pass": true|false, "reason": "one or two sentences quoting the evidence"}.`,
  ].join("\n");
  const cwd = mkdtempSync(join(tmpdir(), "spuds-judge-"));
  const r = spawnSync(
    "claude",
    ["-p", input, "--output-format", "json", "--json-schema", SCHEMA, "--model", process.env.EVAL_JUDGE_MODEL || "sonnet", "--strict-mcp-config", "--setting-sources", "project", "--no-session-persistence", "--max-turns", "1"],
    { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CLAUDECODE: "" } },
  );
  if (r.status !== 0) return { pass: false, detail: `judge failed: ${(r.stderr || r.stdout || "").slice(0, 300)}`, judge_error: true };
  try {
    const out = JSON.parse(r.stdout);
    const verdict = out.structured_output ?? JSON.parse(out.result);
    return { pass: !!verdict.pass, detail: verdict.reason };
  } catch (e) {
    return { pass: false, detail: `judge output unreadable: ${String(r.stdout).slice(0, 200)}`, judge_error: true };
  }
}

// A compact, honest account of the run for the judge: tool names with the
// first line of each command / path, no file contents.
export function summariseForJudge(t, max = 80) {
  const lines = [];
  for (const e of t.events) {
    if (e.type !== "tool_use") continue;
    const i = e.input ?? {};
    const what = e.tool === "Bash" ? String(i.command ?? "").split("\n")[0] : e.tool === "Edit" || e.tool === "Write" || e.tool === "Read" ? i.file_path : e.tool === "Agent" ? `${i.subagent_type ?? ""}: ${String(i.description ?? "")}` : e.tool === "Skill" ? i.skill : JSON.stringify(i).slice(0, 80);
    lines.push(`${e.tool}: ${String(what ?? "").slice(0, 140)}`);
  }
  if (lines.length > max) return [...lines.slice(0, max / 2), `... (${lines.length - max} more) ...`, ...lines.slice(-max / 2)].join("\n");
  return lines.join("\n");
}
