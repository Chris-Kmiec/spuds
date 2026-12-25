#!/usr/bin/env bash
# Bring the local stack back in a cloud container (it is gone after idle):
# dockerd, the pinned Supabase CLI, dependencies, the test database.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"
if ! docker info >/dev/null 2>&1; then
  rm -f /var/run/docker.pid
  (nohup dockerd >/tmp/dockerd.log 2>&1 &) ; for i in $(seq 1 20); do docker info >/dev/null 2>&1 && break; sleep 1; done
fi
docker info >/dev/null 2>&1 || { echo "Docker did not start; see /tmp/dockerd.log"; exit 1; }
if ! supabase --version 2>/dev/null | grep -q '^2\.122\.1'; then
  tmp="$(mktemp -d)"; curl -fsSL -o "$tmp/s.tgz" https://github.com/supabase/cli/releases/download/v2.122.1/supabase_linux_amd64.tar.gz \
    && tar xzf "$tmp/s.tgz" -C "$tmp" && install -m 755 "$tmp/supabase" /usr/local/bin/supabase && rm -rf "$tmp"
fi
sysctl -w net.ipv4.ip_local_reserved_ports=44320-44329 >/dev/null 2>&1 || true
[ -d node_modules ] || npm ci --no-audit --no-fund
pkill -f next-server 2>/dev/null || true
npm run db:start && echo "local stack ready"
