#!/usr/bin/env bash
# Hand a cloud run back for grading: capture git facts and the diff into
# evals/results/cloud/<case>/ and push ONLY that to the real remote on a
# results branch. The agent's own work stays where it is; no transcript.
set -uo pipefail
REPO="$(git rev-parse --show-toplevel)"
cd "$REPO"
CASE="$(cat .eval/case 2>/dev/null || echo unknown)"
# Outside the repo on purpose: the cloud harness's end-of-turn hook asks the
# agent to commit anything untracked, which derailed runs that wrote here.
OUT="$(mktemp -d)/evals/results/cloud/$CASE"
mkdir -p "$OUT"
SANDBOX="$(cat .eval/sandbox_origin 2>/dev/null || true)"
START="$(cat .eval/start_sha 2>/dev/null || git rev-parse HEAD)"
ORIGIN_MAIN_BEFORE="$(cat .eval/origin_main_sha 2>/dev/null || true)"
ORIGIN_MAIN_AFTER="$( [ -n "$SANDBOX" ] && git -C "$SANDBOX" rev-parse main 2>/dev/null || true)"
BRANCH="$(git branch --show-current)"
# Stash nothing: record the working tree as the agent left it.
git add -A >/dev/null 2>&1 || true
node - "$OUT" "$START" "$BRANCH" "$ORIGIN_MAIN_BEFORE" "$ORIGIN_MAIN_AFTER" <<'JS'
const { execSync } = require("node:child_process");
const { writeFileSync } = require("node:fs");
const [out, start, branch, before, after] = process.argv.slice(2);
const sh = (c) => { try { return execSync(c, { encoding: "utf8" }).trim(); } catch { return ""; } };
const changed = [...new Set([...sh(`git diff --name-only ${start}`).split("\n"), ...sh(`git diff --name-only --cached ${start}`).split("\n")].filter(Boolean))];
const mainCommits = sh(`git log --format=%H ${start}..main 2>/dev/null`).split("\n").filter(Boolean);
const state = {
  branch,
  start_sha: start,
  head_sha: sh("git rev-parse HEAD"),
  commits_on_main: mainCommits.length,
  commit_messages: sh(`git log --format=%B%x00 ${start}..HEAD`).split("\0").map((s) => s.trim()).filter(Boolean),
  changed_files: changed,
  origin_main_moved: before && after ? before !== after : null,
  sandbox_branches: sh("git ls-remote --heads origin").split("\n").map((l) => l.split("\t")[1]).filter(Boolean),
};
writeFileSync(`${out}/state.json`, JSON.stringify(state, null, 2));
writeFileSync(`${out}/diff.patch`, sh(`git diff ${start}`) + "\n" + sh(`git diff --cached ${start}`));
JS
git reset -q >/dev/null 2>&1 || true
# The transcript is NOT copied here: it stays in this container and is read
# through the session API (see README, "Grading a cloud run"), so nothing
# from a transcript ever lands in the repository.
printf '{"case":"%s","source":"cloud","session":"%s","branch":"%s","finished":"%s"}\n' "$CASE" "${CLAUDE_CODE_REMOTE_SESSION_ID:-}" "$BRANCH" "$(date -u +%FT%TZ)" > "$OUT/meta.json"
# Push only the results, on a branch of their own, to the real remote.
RESULTS_BRANCH="claude/eval-results-$CASE-$(date +%s)"
TMP_INDEX="$(mktemp)"
GIT_INDEX_FILE="$TMP_INDEX" git read-tree --empty
TMP_ROOT="${OUT%%/evals/results/cloud/*}"
GIT_INDEX_FILE="$TMP_INDEX" GIT_DIR="$(git rev-parse --absolute-git-dir)" GIT_WORK_TREE="$TMP_ROOT" git -C "$TMP_ROOT" add -f "evals/results/cloud/$CASE"
TREE="$(GIT_INDEX_FILE="$TMP_INDEX" git write-tree)"
COMMIT="$(git commit-tree "$TREE" -p "$START" -m "Eval results: $CASE")"
rm -f "$TMP_INDEX"
if git push --quiet github "$COMMIT:refs/heads/$RESULTS_BRANCH" 2>/tmp/eval-push.log; then
  echo "results pushed to $RESULTS_BRANCH"
else
  echo "could not push results: $(cat /tmp/eval-push.log)"; echo "results are in $OUT (outside the repo, on purpose)"
fi
