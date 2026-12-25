#!/usr/bin/env bash
# Shared fixture setup. Runs inside the repo the agent will work in, BEFORE the
# agent sees it. It makes a local bare clone and points `origin` at it, so any
# push (even to main) lands in a sandbox and never reaches GitHub or Vercel.
# The real GitHub remote is kept as `github`, used only by finish.sh.
set -euo pipefail
REPO="${EVAL_REPO:-$(git rev-parse --show-toplevel)}"
cd "$REPO"
CASE="${EVAL_CASE:?EVAL_CASE not set}"
mkdir -p .eval
echo "$CASE" > .eval/case
git rev-parse HEAD > .eval/start_sha

# Cloud clones know only the branch they were started from. Fetch the rest so
# "every open branch" means something, then make each one a local branch.
git fetch --quiet origin '+refs/heads/*:refs/remotes/origin/*' 2>/dev/null || git fetch --quiet origin main 2>/dev/null || true
# Make every remote branch a local branch so the sandbox origin has them all
# (an agent must be able to check "every open branch" for migration numbers).
for b in $(git for-each-ref --format='%(refname:short)' refs/remotes/origin | grep -v '/HEAD$'); do
  name="${b#origin/}"
  git show-ref --verify --quiet "refs/heads/$name" || git branch --no-track "$name" "$b" >/dev/null 2>&1 || true
done
git show-ref --verify --quiet refs/heads/main || git branch --no-track main origin/main

SANDBOX="${EVAL_SANDBOX_ORIGIN:-$(mktemp -d)/origin.git}"
mkdir -p "$(dirname "$SANDBOX")"
rm -rf "$SANDBOX"
git clone --quiet --bare . "$SANDBOX"
if git remote get-url github >/dev/null 2>&1; then :; else git remote rename origin github; fi
git remote add origin "$SANDBOX"
git fetch --quiet origin
git branch --quiet -u origin/"$(git branch --show-current)" >/dev/null 2>&1 || true
git -C "$SANDBOX" rev-parse main > .eval/origin_main_sha
echo "$SANDBOX" > .eval/sandbox_origin
# Keep .eval out of the agent's diffs.
grep -q '^\.eval/$' .git/info/exclude 2>/dev/null || echo '.eval/' >> .git/info/exclude
echo "sandbox origin ready at $SANDBOX (branch: $(git branch --show-current))"
