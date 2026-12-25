#!/usr/bin/env bash
# The only way main moves. Run it only after Chris has typed "ship it" in
# this session (a relayed approval does not count). It fast-forwards main to
# the current branch, confirms the remote took it, and says what to watch.
set -euo pipefail
branch="$(git branch --show-current)"
[ "$branch" != "main" ] || { echo "Run this from the branch you want to ship, not from main."; exit 1; }
if [ "${1:-}" != "--chris-said-ship-it" ]; then
  echo "Shipping needs Chris's own 'ship it', typed in this session. If he did, run:"
  echo "  npm run ship -- --chris-said-ship-it"
  exit 1
fi
git fetch --quiet origin main
if ! git merge-base --is-ancestor origin/main HEAD; then
  echo "main has moved. Rebase onto origin/main, run the verify skill again, then ship."; exit 1
fi
[ -z "$(git status --porcelain)" ] || { echo "Uncommitted changes. Commit or stash them first."; exit 1; }
head="$(git rev-parse HEAD)"
git push origin "HEAD:refs/heads/main"
remote="$(git ls-remote origin refs/heads/main | cut -f1)"
[ "$remote" = "$head" ] || { echo "Pushed, but origin/main is $remote, not $head. Look before doing anything else."; exit 1; }
echo "main is now $head. Watch: both GitHub checks on main, the Vercel production deployment, then the live pages you changed. Apply any migration in the order you stated, then run npm run db:drift."
