#!/usr/bin/env bash
# Synthetic only. Two empty PG17 clusters with private Unix sockets, no TCP.
set -euo pipefail
umask 077
for name in ${!PG@}; do unset "$name"; done
export PGUSER=postgres PGDATABASE=postgres PGPORT=5432
d=$(mktemp -d /tmp/otcs-recovery.XXXXXXXX)
export OTCS_KEYS="$d/keys"
mkdir "$OTCS_KEYS"
trap 'for c in source target; do if [[ -f "$d/$c/postmaster.pid" ]]; then pg_ctl -D "$d/$c" -m fast -w stop >/dev/null; fi; done' EXIT
# Ephemeral synthetic keys only. The Mac setup always requires passphrases.
openssl genrsa -out "$OTCS_KEYS/recovery.key" 3072
openssl req -new -x509 -sha256 -days 1 -key "$OTCS_KEYS/recovery.key" -subj /CN=Fixture -out "$OTCS_KEYS/recovery.crt"
openssl genrsa -out "$OTCS_KEYS/signing.key" 3072
openssl rsa -in "$OTCS_KEYS/signing.key" -pubout -out "$OTCS_KEYS/signing.pub"
for c in source target; do
  export PGHOST="$d/$c"
  initdb -D "$PGHOST" -U postgres --no-locale -E UTF8 -A trust >/dev/null
  pg_ctl -D "$PGHOST" -o "-h '' -k $PGHOST -p 5432" -l "$d/$c.log" -w start >/dev/null
  psql -Xq -v ON_ERROR_STOP=1 -c 'create schema extensions; create extension pgcrypto with schema extensions; create role anon; create role authenticated; create role service_role;'
done
export PGHOST="$d/source"
for f in tests/hosted/baseline.sql supabase/migrations/20261213*.sql tests/hosted/{admin,original-admin}.sql supabase/migrations/202612{14,15}*.sql; do
  psql -Xq -v ON_ERROR_STOP=1 -f "$f" >/dev/null
done
psql -Xq -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
select ot_private.set_admin_password('123456');
insert into ot_private.admin_sessions(token_hash,created_at,expires_at,revoked_at) values
('valid',now(),now()+interval '1 hour',null),
('revoked',now(),now()+interval '1 hour',now()),
('expired',now()-interval '2 hours',now()-interval '1 hour',null);
insert into ot_private.admin_login_attempts(client_identifier,successful) select 'fixture',false from generate_series(1,5);
insert into employees(employee_name,seniority_number,department,active) select 'Synthetic '||i,i,'CI',i<5 from generate_series(3,10) i;
select ot_private.adjust_ot_hours('valid',1,1) from generate_series(1,4);
SQL
# Fingerprint a canonical logical export without printing any rows.
fingerprint() {
  pg_dump -n public -n ot_private --restrict-key=SyntheticRehearsalOnly | sha256sum
}
before=$(fingerprint)
# Simulate provider metadata in the disposable cluster only.
psql -Xq -v ON_ERROR_STOP=1 -c 'create schema auth; create schema storage; create schema vault; create table auth.users(id int); create table storage.objects(id int); create table storage.buckets(id int); create table vault.secrets(id int);'
export OTCS_OUTPUT="$d/capture" OTCS_INVENTORY="$d/inventory"
echo 'Synthetic only' > "$OTCS_INVENTORY"
export PGSERVICEFILE="$d/pg_service.conf"
printf '[fixture]\nhost=%s/source\nuser=postgres\ndbname=postgres\n' "$d" > "$PGSERVICEFILE"
# This disposable socket cannot use TLS. Replace only its transport assertion.
sed 's/(select ssl from pg_stat_ssl where pid=pg_backend_pid())/(inet_server_addr() is null)/' recovery/capture.sh > "$d/socket.sh"
cp recovery/verify.sh "$d/"
PGSERVICE=fixture bash "$d/socket.sh"
cp -R "$OTCS_OUTPUT" "$d/replica"
bash recovery/verify.sh "$d/replica"
bash recovery/check-archive.sh "$d/replica"
printf 'bad' >> "$OTCS_OUTPUT/app.enc"
if bash recovery/verify.sh "$OTCS_OUTPUT" >/dev/null 2>&1; then exit 1; fi
decrypt() {
  openssl smime -decrypt -binary -inform DER -in "$d/replica/$1.enc" -recip "$OTCS_KEYS/recovery.crt" -inkey "$OTCS_KEYS/recovery.key"
}
decrypt inventory | cmp - "$OTCS_INVENTORY"
decrypt dependencies | grep -q '"extensions"'
export PGHOST="$d/target"
psql -Xq -v ON_ERROR_STOP=1 -c 'create role ot_auth_backend nologin noinherit; grant ot_auth_backend to postgres; grant usage on schema extensions to ot_auth_backend;'
decrypt app | pg_restore -l | sed -E '/ SCHEMA - public pg_database_owner$/s/^/;/' > "$d/list"
decrypt app | pg_restore -L "$d/list" --single-transaction --exit-on-error -d postgres
[[ "$(fingerprint)" == "$before" ]] || { echo 'Logical export mismatch'; exit 1; }
psql -Xq -v ON_ERROR_STOP=1 <<'SQL'
do $$
begin
 if (select count(*) from employees)<>13 or (select count(*) from employees where active)<>7
 or (select count(*) from ot_private.ot_hour_adjustments)<>4
 or ot_private.verify_admin_password('123456') is not true
 or ot_private.is_login_blocked('fixture') is not true
 or ot_private.is_admin_session_valid('valid') is not true
 or ot_private.is_admin_session_valid('revoked') is not false
 or ot_private.is_admin_session_valid('expired') is not false
 or ot_private.is_admin_session_valid('unknown') is not false
 or has_schema_privilege('anon','ot_private','usage')
 or has_table_privilege('anon','ot_history_display','UPDATE')
 or not has_table_privilege('authenticated','ot_history_display','SELECT')
 then raise exception 'Recovery checks failed'; end if;
end $$;
SQL
echo 'Encrypted synthetic restore, logical equivalence, roster, adjustments, PIN, lockout, sessions and grants passed'
# Exercise the accepted validation handler against this restored cluster.
# Replace only its transport (Unix socket) and HTTP listener (in-process).
psql -Xq -v ON_ERROR_STOP=1 <<'SQL'
alter role ot_auth_backend login;
update ot_private.admin_sessions set token_hash=encode(sha256(convert_to(repeat(case token_hash when 'valid' then 'a' when 'expired' then 'b' else 'c' end,64),'UTF8')),'hex');
SQL
cat > "$d/validate.ts" <<'TS'
import postgres from "npm:postgres@3.4.7";
import assert from "node:assert/strict";
const connect = () => postgres({path:Deno.args[0],database:"postgres",username:"ot_auth_backend",max:1,prepare:false});
let validate: (req:Request)=>Promise<Response>;
function listen(h:typeof validate){validate=h;}
TS
sed '1d;s/^Deno.serve(/listen(/' supabase/functions/admin-validate/index.ts >> "$d/validate.ts"
cat >> "$d/validate.ts" <<'TS'
for(const [token,expected] of [["a".repeat(64),200],["b".repeat(64),401],["c".repeat(64),401],["d".repeat(64),401],["x",401]]){
 const result=await validate!(new Request("https://fixture.invalid",{method:"POST",headers:{Origin:"https://piji526413.github.io"},body:JSON.stringify({token})}));
 assert.equal(result.status,expected);
 assert.equal((await result.json()).valid,expected===200);
}
console.log("Accepted Edge validation handler against restored DB passed");
TS
socket="$PGHOST/.s.PGSQL.5432"
OT_AUTH_DB_PORT=5432 deno run --cached-only --no-lock --node-modules-dir=none --allow-env --allow-read="$d" --allow-write="$socket" --allow-net=unix:"$socket" "$d/validate.ts" "$socket"
