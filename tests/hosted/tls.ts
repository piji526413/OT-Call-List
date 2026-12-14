// Isolated PostgreSQL with a localhost-only leaf certificate and private test CA.
import assert from "node:assert/strict";
import { connect } from "../../supabase/functions/_shared/db.ts";
assert.equal(Deno.env.get("OT_AUTH_DB_HOST"), "localhost");
const ca = Deno.env.get("OT_AUTH_DB_CA");
assert(ca);
async function probe(mismatch = false) {
  const db = connect();
  if (mismatch) {
    Object.assign(db.options.ssl as object, { servername: "wrong.invalid" });
  }
  try {
    const [row] =
      await db`select ssl,version from pg_stat_ssl where pid=pg_backend_pid()`;
    assert.equal(row.ssl, true);
    console.log(row.version);
  } finally {
    await db.end({ timeout: 1 });
  }
}
await probe();
Deno.env.delete("OT_AUTH_DB_CA");
await assert.rejects(probe, /issuer|certificate|UnknownIssuer/i);
Deno.env.set("OT_AUTH_DB_CA", ca);
await assert.rejects(
  () => probe(true),
  /hostname|altnames|NotValidForName|cert.*name/i,
);
console.log("Untrusted CA and mismatched hostname rejected");
