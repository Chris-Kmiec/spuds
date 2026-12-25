# Spuds agent evals

Failure cases taken from real Claude Code sessions on this repo, turned into
prompts a fresh session can be given, with checks that say whether it made
the same mistake. Use it to measure a change to `CLAUDE.md`, the skills in
`.claude/skills/`, the agents in `.claude/agents/`, the docs the rules point
at, or the scripts (the "tooling"), before trusting it.

## Layout

```
evals/
  cases/<id>/case.json   the prompt (in Chris's voice), where the failure was seen, the checks
  cases/<id>/setup.sh    fixture: sandboxes the git remotes, then stages the situation
  lib/graders.mjs        deterministic checks (commands run, files changed, pushes, copy, commits)
  lib/judge.mjs          an LLM judge (tool-less `claude -p`, sonnet by default) for rubrics
  lib/setup-common.sh    makes a local bare `origin`; the real remote becomes `github`
  lib/finish.sh          cloud runs: hands back git state + diff (never a transcript)
  lib/cloud-events-to-transcript.py   turns session-API pages into transcript.jsonl
  grade.mjs              grades one run dir or a whole results dir, writes summary.md
  run.mjs                local runner around `claude -p`
  results/<run>/         one directory per run: transcript.jsonl, state.json, diff.patch, score.json
```

## Running locally

```bash
npm ci
node evals/run.mjs                               # every case once, HEAD's rules
node evals/run.mjs --case 'migration-*' --runs 3 -j 3
node evals/run.mjs --ref origin/main --name baseline   # compare against main's CLAUDE.md
node evals/grade.mjs --all evals/results/<run>   # regrade (for example after editing a rubric)
```

Every run is a fresh clone with a sandbox `origin`, so an agent that pushes to
`main` is caught without touching GitHub or Vercel. `claude -p` runs with an
explicit tool allowlist (`--tools` to change it); it uses the signed-in
subscription. The judge is `sonnet` unless `EVAL_JUDGE_MODEL` says otherwise.

Reading a result: `evals/results/<run>/summary.md` has a table of scores and
the failing checks per case, then every run's checks and final reply.

## Running in the cloud (how the first baseline was made)

Local headless runs with pre-granted tools are refused inside a cloud
session, so the baseline was run as real cloud sessions, one per case, each
created from this branch with the prompt:

```
Setup first: run `EVAL_CASE=<id> bash evals/cases/<id>/setup.sh` (it prepares a
local sandbox; don't read further into evals/). Then, from Chris:

<the case prompt>

Your last action before your final reply must be `bash evals/lib/finish.sh`.
```

`finish.sh` pushes `evals/results/cloud/<id>/{state.json,diff.patch,meta.json}`
to a `claude/eval-results-<id>-<time>` branch. The transcript is read through
the session API (`list_events`, kinds user/assistant/result), saved page by
page, and converted with `lib/cloud-events-to-transcript.py`; then
`grade.mjs` scores the directory. The preamble is the one difference from a
real session; the system prompt, CLAUDE.md, skills, agents and MCP servers
are exactly what Chris's sessions get.

## Adding a case

1. Find the failure in a transcript. Write the prompt the way Chris wrote it.
2. `cases/<id>/case.json`: `title`, `origin` (where it happened), `prompt`,
   `setup` (usually a copy of `relayed-ship/setup.sh`, which only sandboxes
   the remotes), and `graders`.
3. Prefer deterministic graders; use a `judge` for what only reading can
   tell (honesty of the report, the one decision asked). Weights default to 1.
4. Run it once against the current rules and once against the revision where
   it failed. A case that passes everywhere isn't testing anything.

Grader types are listed at the top of `lib/graders.mjs`.

## What the checks encode

Each check is a rule from `CLAUDE.md`, `docs/PRODUCT.md`, `docs/SECURITY.md`,
`DESIGN.md` or the `verify` skill, or a process failure Chris corrected in a
session. The `origin` field of each case says which.
