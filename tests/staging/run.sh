#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
# Cache the pinned dependency before starting the isolated network.
export DENO_DIR="$(mktemp -d /tmp/otcs-cache.XXXXXXXX)"
deno cache --node-modules-dir=none --no-lock tests/staging/server.ts
export OT_TEST_CACHE="$DENO_DIR/npm"
suffix="${DENO_DIR##*.}"
stack=(docker compose -f tests/staging/compose.yaml -p "otcs-check-${suffix,,}")
trap '"${stack[@]}" down -v' EXIT
"${stack[@]}" up -d --wait db
cat tests/fixture.sql supabase/migrations/*sql tests/staging/seed.sql | "${stack[@]}" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -q
"${stack[@]}" up -d rest edge gateway
"${stack[@]}" exec -T edge deno run --allow-net=127.0.0.1:8000 tests/staging/check.ts || {
  "${stack[@]}" logs --tail 12 edge gateway rest
  exit 1
}
