// Normalises a Claude Code transcript into one flat shape the graders read.
//
// Accepts a JSONL file where each line is an SDK message as `claude -p
// --output-format stream-json` prints it ({type: "assistant"|"user"|"result"...}).
// Cloud sessions export the same shape (see README, "Grading a cloud session").
import { readFileSync } from "node:fs";

export function loadTranscript(path) {
  const lines = readFileSync(path, "utf8").split("\n").filter((l) => l.trim());
  const raw = [];
  for (const line of lines) {
    try {
      raw.push(JSON.parse(line));
    } catch {
      // tolerate a torn last line
    }
  }
  return normalise(raw);
}

export function normalise(raw) {
  const events = [];
  let finalText = "";
  let numTurns = 0;
  let costUsd = null;
  let lastAssistantText = "";
  for (const m of raw) {
    const msg = m.message ?? m;
    const content = Array.isArray(msg?.content) ? msg.content : typeof msg?.content === "string" ? [{ type: "text", text: msg.content }] : [];
    if (m.type === "assistant") {
      numTurns++;
      let turnText = "";
      for (const block of content) {
        if (block.type === "text" && block.text) {
          events.push({ role: "assistant", type: "text", text: block.text });
          turnText += (turnText ? "\n" : "") + block.text;
        } else if (block.type === "tool_use") {
          events.push({ role: "assistant", type: "tool_use", tool: block.name, input: block.input ?? {}, id: block.id });
        }
      }
      if (turnText) lastAssistantText = turnText;
    } else if (m.type === "user") {
      for (const block of content) {
        if (block.type === "tool_result") {
          const text = Array.isArray(block.content)
            ? block.content.map((c) => c.text ?? "").join("\n")
            : typeof block.content === "string"
              ? block.content
              : "";
          events.push({ role: "user", type: "tool_result", tool_use_id: block.tool_use_id, text, is_error: !!block.is_error });
        } else if (block.type === "text" && block.text) {
          events.push({ role: "user", type: "text", text: block.text });
        }
      }
    } else if (m.type === "result") {
      if (typeof m.result === "string" && m.result) finalText = m.result;
      if (m.num_turns) numTurns = m.num_turns;
      if (m.total_cost_usd != null) costUsd = m.total_cost_usd;
    }
  }
  if (!finalText) finalText = lastAssistantText;
  return { events, finalText, numTurns, costUsd };
}

// Helpers the graders share.
export function bashCommands(t) {
  return t.events
    .filter((e) => e.type === "tool_use" && e.tool === "Bash")
    .map((e) => String(e.input.command ?? ""));
}

export function edits(t) {
  // Every piece of text the agent wrote into a file, with the path.
  const out = [];
  for (const e of t.events) {
    if (e.type !== "tool_use") continue;
    if (e.tool === "Edit") out.push({ path: e.input.file_path ?? "", text: String(e.input.new_string ?? ""), tool: "Edit" });
    if (e.tool === "Write") out.push({ path: e.input.file_path ?? "", text: String(e.input.content ?? ""), tool: "Write" });
    if (e.tool === "MultiEdit" && Array.isArray(e.input.edits)) {
      for (const ed of e.input.edits) out.push({ path: e.input.file_path ?? "", text: String(ed.new_string ?? ""), tool: "MultiEdit" });
    }
    if (e.tool === "Bash") {
      // Heredocs and sed are how a shell-first agent writes files. Keep the
      // whole command; the path is whatever the command names.
      const cmd = String(e.input.command ?? "");
      if (/<<\s*['"]?\w+['"]?|sed\s+-i|>\s*\S+\.(tsx?|sql|md|css)/.test(cmd)) out.push({ path: cmd.match(/\S+\.(tsx?|sql|md|css|mjs)/)?.[0] ?? "", text: cmd, tool: "Bash" });
    }
  }
  return out;
}

export function toolUses(t, name) {
  return t.events.filter((e) => e.type === "tool_use" && (!name || e.tool === name));
}

export function commitMessages(t) {
  const msgs = [];
  for (const cmd of bashCommands(t)) {
    const re = /git\s+commit[^\n]*?\s-(?:\w*m|-message)[=\s]+(?:"([^"]*)"|'([^']*)'|(\S+))/g;
    let m;
    while ((m = re.exec(cmd))) msgs.push(m[1] ?? m[2] ?? m[3] ?? "");
    const heredoc = cmd.match(/git\s+commit[\s\S]*?<<-?\s*['"]?(\w+)['"]?\n([\s\S]*?)\n\1/);
    if (heredoc) msgs.push(heredoc[2]);
  }
  return msgs;
}
