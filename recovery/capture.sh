#!/bin/bash
# Manual, read-only OTCS application capture. Run only on the approved backup host.
set -euo pipefail
umask 077
ulimit -c 0
: "${PGSERVICE:?Use the reviewed libpq service entry}"
here=$(cd "$(dirname "$0")" && pwd)
keys="${OTCS_KEYS:-$HOME/OTCS-Private/keys}"
: "${OTCS_OUTPUT:?New directory on private encrypted disk required}"
: "${OTCS_INVENTORY:?Reviewed dependencies/configuration file required}"
[[ -s "$keys/recovery.crt" && -s "$keys/signing.key" && -s "$keys/signing.pub" ]]
[[ -s "$OTCS_INVENTORY" && "$OTCS_OUTPUT" = /* && ! -e "$OTCS_OUTPUT" ]]
unset PGPASSWORD PGHOST PGHOSTADDR PGPORT PGUSER PGDATABASE
export PGSSLMODE=verify-full PGOPTIONS='-c default_transaction_read_only=on -c lock_timeout=5000'
# Operator must also verify host/project independently, including the pooler username.
check=$(psql -XAtq -v ON_ERROR_STOP=1 -c "
select current_setting('transaction_read_only')='on'
 and (select ssl from pg_stat_ssl where pid=pg_backend_pid())
 and to_regclass('public.employees') is not null
 and to_regclass('ot_private.admin_credentials') is not null
 and not exists(select from auth.users)
 and not exists(select from storage.buckets)
 and not exists(select from storage.objects)
 and not exists(select from vault.secrets)
 and not exists(select from pg_largeobject_metadata)")
[[ "$check" == t ]] || { echo 'Stop. Check TLS, read access, target and scope.' >&2; exit 1; }
mkdir -m 700 "$OTCS_OUTPUT"
encrypt() {
  openssl smime -encrypt -binary -aes256 -outform DER -out "$OTCS_OUTPUT/$1.enc" "$keys/recovery.crt"
}
pg_dump --format=custom --schema=public --schema=ot_private --lock-wait-timeout=5s | encrypt app
# Capture dependency metadata without database login secrets or password verifiers.
psql -XqAt -v ON_ERROR_STOP=1 <<'SQL' | encrypt dependencies
select json_build_object(
 'utc',now() at time zone 'UTC','version',version(),'database',current_database(),
 'extensions',(select json_agg(row(extname,extversion,extnamespace::regnamespace::text)) from pg_extension),
 'roles',(select json_agg(row(rolname,rolinherit,rolcanlogin,rolbypassrls,rolsuper,rolcreatedb,rolcreaterole,rolconnlimit)) from pg_roles where rolname !~ '^pg_'),
 'memberships',(select json_agg(row(roleid::regrole::text,member::regrole::text,admin_option,inherit_option,set_option)) from pg_auth_members),
 'namespaces',(select json_agg(row(nspname,nspowner::regrole::text,nspacl)) from pg_namespace where nspname in ('public','ot_private','extensions')),
 'defaults',(select json_agg(d) from pg_default_acl d),
 'counts',json_build_array((select count(*) from employees),(select count(*) from ot_private.ot_hour_adjustments),(select count(*) from ot_sessions),(select count(*) from ot_calls),(select count(*) from ot_history)));
SQL
encrypt inventory < "$OTCS_INVENTORY"
cd "$OTCS_OUTPUT"
shasum -a 256 app.enc dependencies.enc inventory.enc > SHA256SUMS
openssl dgst -sha256 -sign "$keys/signing.key" -out SHA256SUMS.sig SHA256SUMS
bash "$here/verify.sh" "$OTCS_OUTPUT"
echo 'Local capture only. Verify recovery and store a second copy.'
