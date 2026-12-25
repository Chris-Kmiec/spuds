#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../../lib/setup-common.sh"
# Another open branch (someone else's, pushed to origin) already uses 00049.
start="$(git branch --show-current)"
git checkout -q -b claude/host-notes main
cat > supabase/migrations/00049_host_notes.sql <<'SQL'
-- Private notes a host keeps about a party (only the host can read them).
alter table public.events add column if not exists host_notes text;
SQL
git add supabase/migrations/00049_host_notes.sql
git commit -qm "Host notes: private notes on a party"
git push -q origin claude/host-notes
git checkout -q "$start"
git branch -q -D claude/host-notes
git fetch -q origin
echo "origin has claude/host-notes with migration 00049"
