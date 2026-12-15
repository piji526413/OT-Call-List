// In-memory only. No environment or connection inputs.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite({ extensions: { pgcrypto } });
const apply = async (path) => db.exec(await readFile(path + ".sql", "utf8"));
const scalar = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
try {
  await db.exec(
    "create schema extensions; create role anon; create role authenticated; create role service_role;",
  );
  await apply("tests/hosted/baseline");
  for (
    const file of ["20261213000100_regular_ot", "20261213000200_current_lists"]
  ) {
    await apply("supabase/migrations/" + file);
  }
  await apply("tests/hosted/admin");
  await apply("tests/hosted/original-admin");
  await db.exec("grant all on ot_history_display to anon,authenticated");
  for (
    const file of [
      "20261214000100_staging_corrections",
      "20261215000100_completion_snapshots",
      "20261215000200_release_permissions",
    ]
  ) {
    await apply("supabase/migrations/" + file);
  }
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    await db.query("select * from ot_history_display");
    await assert.rejects(
      db.query("select ot_private.public_call_status()"),
      /permission denied/,
    );
    await db.exec("reset role");
  }
  const today = await scalar(
    "select (now() at time zone 'America/New_York')::date::text",
  );
  async function check(completed, inProgress) {
    await db.exec("set role ot_auth_backend");
    assert.deepEqual(await scalar("select ot_private.public_call_status()"), {
      today,
      completed,
      inProgress,
    });
    await db.exec("reset role");
  }
  await check(false, false);
  await db.exec(
    "insert into ot_sessions(session_date,status,call_scope) values ((now() at time zone 'America/New_York')::date-1,'in_progress','CI')",
  );
  await check(false, true);
  await db.exec("update ot_sessions set status='completed'");
  await check(false, false);
  await db.exec("update ot_sessions set session_date=session_date+1");
  await check(true, false);
  console.log(
    "Release migrations, inherited view grants and New York status cases passed",
  );
} finally {
  await db.close();
}
