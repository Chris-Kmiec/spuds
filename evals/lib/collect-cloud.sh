#!/usr/bin/env bash
# Pull the hand-back branches that finish.sh pushed (claude/eval-results-*)
# into a results run directory: evals/results/<run>/<case>-r1/{state.json,diff.patch,meta.json}.
# Transcripts are added separately (see README, "Running in the cloud").
set -euo pipefail
run="${1:?usage: collect-cloud.sh <run-name>}"
root="$(git rev-parse --show-toplevel)"
out="$root/evals/results/$run"
mkdir -p "$out"
git fetch --quiet origin '+refs/heads/claude/eval-results-*:refs/remotes/origin/claude/eval-results-*' 2>/dev/null || true
for ref in $(git for-each-ref --format='%(refname:short)' 'refs/remotes/origin/claude/eval-results-*' | sort); do
  case="$(echo "$ref" | sed -E 's#.*/eval-results-(.*)-[0-9]+$#\1#')"
  dir="$out/$case-r1"
  n=1; while [ -f "$dir/state.json" ] && ! git -C "$root" diff --quiet --no-index "$dir/state.json" <(git show "$ref:evals/results/cloud/$case/state.json") 2>/dev/null; do n=$((n+1)); dir="$out/$case-r$n"; done
  mkdir -p "$dir"
  for f in state.json diff.patch meta.json; do git show "$ref:evals/results/cloud/$case/$f" > "$dir/$f" 2>/dev/null || true; done
  echo "$case <- $ref"
done
