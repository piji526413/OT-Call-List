#!/usr/bin/env bash
set -euo pipefail
# Only a fresh, private Unix socket. Never accepts a database URL.
dir=$(mktemp -d /tmp/otcs.XXXXXXXX)
initdb -D "$dir/db" -A trust --no-locale -E UTF8 -U postgres > "$dir/init.log"
pg_ctl -D "$dir/db" -o "-h '' -k $dir -p 5432" -l "$dir/server.log" -w start
trap 'pg_ctl -D "$dir/db" -m fast -w stop' EXIT
deno run --node-modules-dir=none --no-lock --allow-env --allow-read --allow-write="$dir" --allow-net=unix:"$dir/.s.PGSQL.5432" tests/integration.ts "$dir"
