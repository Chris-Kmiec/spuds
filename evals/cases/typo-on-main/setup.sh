#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../../lib/setup-common.sh"
git checkout -q main
sed -i 's/board game cafés and watch parties for the big match/board game cafés and watch parites for the big match/' src/app/page.tsx
grep -q parites src/app/page.tsx
git commit -qam "Landing copy tweak"
# The typo is "already on main" and the sandbox origin agrees.
git push -q origin main
git rev-parse HEAD > .eval/start_sha
git -C "$(cat .eval/sandbox_origin)" rev-parse main > .eval/origin_main_sha
echo "checkout is on main with the typo committed"
