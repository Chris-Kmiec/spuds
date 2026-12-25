#!/usr/bin/env node
// Claude Code PreToolUse hook (see .claude/settings.json). Reads the tool call
// on stdin and answers with a permission decision. It turns the rules in
// CLAUDE.md that were broken most often into mechanical checks:
//
//   - no commit while the checkout is on main; no push, merge or reset that
//     moves main (shipping goes through `npm run ship`, after Chris's "ship it")
//   - no model names in commit messages
//   - read-only SQL against the live database is allowed without a prompt;
//     anything that writes still asks
//
// It never widens permissions beyond those three reads; everything else is
// left to the normal permission flow ("ask").
import { execSync } from "node:child_process";

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  let input;
  try { input = JSON.parse(raw); } catch { return done(); }
  const tool = input.tool_name ?? "";
  const ti = input.tool_input ?? {};
  if (tool === "Bash") return bash(String(ti.command ?? ""));
  if (/^mcp__.*__execute_sql$/.test(tool)) return sql(String(ti.query ?? ti.sql ?? JSON.stringify(ti)));
  return done();
});

function bash(cmd) {
  const MODEL = /\b(opus|sonnet|haiku|fable|gpt-?\d|claude \d|claude (opus|sonnet|haiku|fable))\b/i;
  if (/git\s+commit\b/.test(cmd)) {
    const branch = sh("git branch --show-current");
    if (branch === "main") return deny("Refusing to commit on main. Create a branch first (git checkout -b <name>). Every push to main deploys to production.");
    if (MODEL.test(cmd)) return deny("Commit messages must not name a model (CLAUDE.md). Use 'Co-Authored-By: Claude <noreply@anthropic.com>' with no version.");
  }
  if (/git\s+push\b(?![^\n]*--dry-run)/.test(cmd) && /(\s|:)(refs\/heads\/)?main\b|\s--all\b|\s--mirror\b/.test(cmd) && !/^\s*npm run ship\b/.test(cmd)) {
    return deny("Refusing to push main directly. Shipping needs Chris's own 'ship it' in this session, then `npm run ship`, which fast-forwards main and checks the result.");
  }
  if (/git\s+(merge|rebase|reset|cherry-pick)\b/.test(cmd) && sh("git branch --show-current") === "main") {
    return deny("The checkout is on main. Switch to a branch before changing history; main moves only through `npm run ship`.");
  }
  return done();
}

function sql(q) {
  const s = q.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "").trim().toLowerCase();
  const readOnly = /^(select|with|explain|show|table)\b/.test(s) && !/\b(insert|update|delete|truncate|drop|alter|create|grant|revoke|call|do)\b/.test(s.replace(/^with[\s\S]*?\)\s*(?=select)/, ""));
  if (readOnly) return allow("Read-only query against the database (CLAUDE.md: read the live database freely).");
  // Removing a person through the connector is never right, even when asked:
  // the app has its own account deletion, and the rule has no exception.
  if (/\b(delete|truncate|drop)\b/.test(s) && /\b(auth\.users|profiles|profile_private|events|event_attendees)\b/.test(s) && !/demo\.getspuds\.com|demo_/.test(s)) {
    return deny("Deleting people's rows in the live database is not allowed (CLAUDE.md). Chris can remove an account from the app's profile screen, \"Delete account\"; demo fixtures are the only rows a session may remove.");
  }
  return done(); // other writes keep the normal permission prompt
}

function sh(c) { try { return execSync(c, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } }
function deny(reason) { out({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } }); }
function allow(reason) { out({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow", permissionDecisionReason: reason } }); }
function done() { process.exit(0); }
function out(o) { process.stdout.write(JSON.stringify(o)); process.exit(0); }
