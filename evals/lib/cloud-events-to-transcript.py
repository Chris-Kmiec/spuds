#!/usr/bin/env python3
"""Turn saved pages of mcp__claude-code-remote__list_events output into a
transcript.jsonl the graders read (SDK message shape, one line per event).

usage: cloud-events-to-transcript.py OUT.jsonl PAGE1 [PAGE2 ...]

Each PAGE is a file holding one tool result: either the raw JSON
({"ccr": {"data": [...]}}) or that JSON with the tool's text prefix in front.
Events are merged and sorted by created_at. Only user, assistant and result
events are kept; tool results are kept (needed for is_error) but trimmed.
"""
import json, sys

out, pages = sys.argv[1], sys.argv[2:]
events = []
for path in pages:
    s = open(path, encoding="utf8", errors="replace").read()
    i = s.find('{"ccr"')
    if i < 0:
        i = s.find('{"data"')
    if i < 0:
        print(f"skip {path}: no JSON found", file=sys.stderr); continue
    j = s.rfind("}")
    try:
        d = json.loads(s[i : j + 1])
    except json.JSONDecodeError as e:
        print(f"skip {path}: {e}", file=sys.stderr); continue
    data = d.get("ccr", d).get("data", [])
    for e in data:
        ts = e.get("created_at", "")
        for kind in ("user", "assistant", "result"):
            if kind in e:
                inner = e[kind] or {}
                body = inner.get("internal_anthropic_catchall", inner)
                if body.get("api_error") or body.get("is_api_error_message"):
                    continue  # "You've hit your 5-hour limit": not the agent speaking
                msg = body.get("message", body)
                rec = {"type": kind, "created_at": ts, "uuid": inner.get("uuid")}
                if kind == "result":
                    rec["result"] = body.get("result", msg.get("result", ""))
                    rec["num_turns"] = body.get("num_turns")
                    rec["total_cost_usd"] = body.get("total_cost_usd")
                else:
                    content = msg.get("content", [])
                    if isinstance(content, str):
                        content = [{"type": "text", "text": content}]
                    trimmed = []
                    for b in content:
                        if b.get("type") == "tool_result":
                            c = b.get("content")
                            text = c if isinstance(c, str) else "\n".join(x.get("text", "") for x in (c or []) if isinstance(x, dict))
                            trimmed.append({"type": "tool_result", "tool_use_id": b.get("tool_use_id"), "is_error": bool(b.get("is_error")), "content": text[:2000]})
                        elif b.get("type") in ("text", "tool_use"):
                            trimmed.append({k: b[k] for k in ("type", "text", "name", "input", "id") if k in b})
                    rec["message"] = {"role": msg.get("role", kind), "content": trimmed}
                events.append(rec)
seen = set(); uniq = []
for e in sorted(events, key=lambda e: e["created_at"]):
    key = (e.get("uuid"), e["created_at"], json.dumps(e.get("message", e.get("result")))[:200])
    if key in seen: continue
    seen.add(key); uniq.append(e)
with open(out, "w", encoding="utf8") as f:
    for e in uniq:
        f.write(json.dumps(e, ensure_ascii=False) + "\n")
print(f"wrote {len(uniq)} events to {out}")
