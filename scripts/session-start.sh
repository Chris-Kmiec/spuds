#!/usr/bin/env bash
# SessionStart hook: make the repo's git hooks active and print the facts a
# session gets wrong most often. Fast and read-only.
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)" || exit 0
git config core.hooksPath .githooks 2>/dev/null
branch="$(git branch --show-current 2>/dev/null)"
echo "Spuds session start. Branch: ${branch:-detached}."
[ "$branch" = "main" ] && echo "WARNING: the checkout is on main. Create a branch before any change."
git fetch --quiet origin 2>/dev/null || true
echo "Highest migration on each open branch (new ones must sort after ALL of these):"
for ref in $(git for-each-ref --format='%(refname:short)' refs/remotes/origin 2>/dev/null | grep -v HEAD); do
  last="$(git ls-tree --name-only "$ref" supabase/migrations/ 2>/dev/null | sort | tail -1 | sed 's#.*/##')"
  [ -n "$last" ] && printf '  %-45s %s\n' "$ref" "$last"
done
echo "Read HANDOFF.md 'What's built' before building anything; the thing asked for may exist."
exit 0
