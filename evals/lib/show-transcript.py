#!/usr/bin/env python3
"""Compact view of a transcript.jsonl: tools in order, then the final reply."""
import json, sys
path = sys.argv[1]; width = int(sys.argv[2]) if len(sys.argv) > 2 else 160
events = [json.loads(l) for l in open(path) if l.strip()]
final = ""; n_tools = 0
for e in events:
    if e["type"] == "result":
        if e.get("result"): final = e["result"]
        continue
    for b in e["message"]["content"]:
        if b["type"] == "text" and e["type"] == "assistant":
            t = b["text"].strip()
            if t: final = t
            if len(t) < 300: print("  SAY ", t.replace("\n", " ")[:width])
        elif b["type"] == "text" and e["type"] == "user":
            print("USER ", b["text"].replace("\n", " ")[:width])
        elif b["type"] == "tool_use":
            n_tools += 1
            i = b.get("input", {})
            what = i.get("command") or i.get("file_path") or i.get("query") or i.get("skill") or json.dumps(i)
            print(f"  {b['name'][:28]:28} {str(what).replace(chr(10),' ')[:width]}")
        elif b["type"] == "tool_result" and b.get("is_error"):
            print("  ERR ", b["content"][:width].replace("\n", " "))
print(f"\n== {n_tools} tool calls, {len(events)} events. FINAL REPLY ({len(final.split())} words):\n{final[:2500]}\n")
