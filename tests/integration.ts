// deno-lint-ignore no-import-prefix -- Pin the same driver in standalone Edge bundles and isolated tests.
import postgres from "npm:postgres@3.4.7";
import assert from "node:assert/strict";
import { handler, verifiedHost } from "../supabase/functions/_shared/ot.ts";
assert.equal(verifiedHost("db.example.invalid"), "db.example.invalid");
for (
  const host of ["127.0.0.1", "::1", "host,other", "host/path", "db:5432", ""]
) {
  assert.throws(() => verifiedHost(host));
}
const [dir] = Deno.args;
assert.match(dir, /^\/tmp\/otcs\.[a-zA-Z0-9]{8}$/);
const open = (username: string) =>
  postgres({
    path: dir + "/.s.PGSQL.5432",
    username,
    database: "postgres",
    prepare: false,
    max: 1,
  });
const db = open("postgres");
const token = "f".repeat(64);
const hash = Array.from(
  new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
  ),
  (x) => x.toString(16).padStart(2, "0"),
).join("");
async function call(
  endpoint: Parameters<typeof handler>[0],
  body = {},
  key = token,
) {
  const r = await handler(endpoint, () => open("ot_auth_backend"))(
    new Request("https://test.invalid", {
      method: "POST",
      headers: { Authorization: "Bearer " + key },
      body: JSON.stringify(body),
    }),
  );
  const result = await r.json();
  assert.notEqual(r.status, 500, JSON.stringify(result));
  return { status: r.status, ...result };
}
try {
  const fixture = await Deno.readTextFile("tests/fixture.sql");
  await db.unsafe(fixture.replace("'test'", "'" + hash + "'")).simple();
  await db.unsafe(
    await Deno.readTextFile(
      "supabase/migrations/20261213000100_regular_ot.sql",
    ),
  ).simple();
  await db.unsafe(await Deno.readTextFile("supabase/migrations/20261215000100_completion_snapshots.sql")).simple();
  await db`insert into employees(id,department) values(1,'CI'),(2,'CTA'),(3,'Painter')`;
  assert.equal((await call("status", {}, "b".repeat(64))).status, 401);
  assert.equal((await call("start", { scope: "other" })).status, 400);
  const starts = await Promise.all([
    call("start", { scope: "CI" }),
    call("start", { scope: "CI" }),
  ]);
  assert.deepEqual(starts.map((x) => x.status).sort(), [200, 409]);
  const first = { session_id: starts.find((x) => x.success).session_id };
  assert.equal((await call("complete", first)).status, 409);
  assert.equal((await call("cancel", first)).status, 200);
  const s = {
    session_id: (await call("start", { scope: "Painter" })).session_id,
  };
  const action = {
    ...s,
    operation: "submit",
    response: "P",
    tour_change: true,
  };
  assert.equal(
    (await call("action", { ...action, employee_id: 1 })).status,
    409,
  );
  for (const employee_id of [2, 3]) {
    assert.equal(
      (await call("action", { ...action, employee_id })).status,
      200,
    );
  }
  assert.equal((await call("status")).active.actions.length, 2);
  const ends = await Promise.all([call("complete", s), call("complete", s)]);
  assert.deepEqual(ends.map((x) => x.status).sort(), [200, 409]);
  assert.equal(
    (await db`select sum(painter_ot_hours)::int total from employees`)[0].total,
    8,
  );
  assert.equal((await call("start", { scope: "Combined" })).status, 409);
  assert.equal((await call("status")).completed, true);
  console.log("Edge and PostgreSQL concurrency checks passed");
  await db.unsafe(
    await Deno.readTextFile(
      "supabase/migrations/20261213000200_current_lists.sql",
    ),
  ).simple();
  const publication = await Deno.readTextFile("supabase/migrations/20261214000100_staging_corrections.sql");
  await db.unsafe(publication.slice(publication.indexOf("alter table public.holiday_ot")).replace("commit;","")).simple();
  const catalog = await db`select name from holiday_catalog order by slot`;
  assert.deepEqual(
    catalog.map((row) => row.name),
    JSON.parse(await Deno.readTextFile("tests/holidays.json")),
  );
  const snapshot = () =>
    db`select to_jsonb(e) as row from employees e order by id`;
  const before = await snapshot();
  const bad = "a".repeat(64);
  for (const endpoint of ["holiday", "assignment"] as const) {
    assert.equal(
      (await call(endpoint, { operation: "read" }, bad)).status,
      401,
    );
  }
  assert.equal((await call("holiday", { operation: "read" })).list, null);
  const start = { operation: "start", slot: 6, date: "2026-07-03" };
  for (const operation of ["publish", "clear"]) {
    const body = { operation, message: "Unauthorized test" };
    for (const key of [bad, ""]) {
      assert.equal((await call("assignment", body, key)).status, 401);
    }
  }
  await assert.rejects(
    db`insert into holiday_catalog values(12,'Extra holiday')`,
    /check constraint/,
  );
  assert.equal((await call("holiday", { ...start, slot: 12 })).status, 409);
  let list = (await call("holiday", start)).list;
  assert.equal(list.committed, false);
  assert.equal(list.slot, 6);
  assert.equal(list.work_date, "2026-07-03");
  assert.equal(
    (await db`select count(*)::int n from holiday_catalog`)[0].n,
    11,
  );
  const draft = list.revision;
  for (const choice of ["C", "N/C", "", null]) {
    assert.equal(
      (await call("holiday", {
        operation: "save",
        revision: draft,
        choices: { 1: choice },
      })).status,
      409,
    );
  }
  assert.equal(
    (await call("holiday", {
      operation: "save",
      revision: draft,
      choices: { 999: "P" },
    })).status,
    409,
  );
  const choices = { 1: "S", 2: "P" };
  list =
    (await call("holiday", { operation: "save", revision: draft, choices }))
      .list;
  assert.deepEqual(
    (await call("holiday", { operation: "read" })).list.choices,
    choices,
  );
  await db`set role anon`;
  assert.equal((await db`select * from holiday_ot`)[0].pending, true);
  await assert.rejects(db`delete from holiday_ot`, /permission denied/);
  await db`reset role`;
  assert.equal(
    (await call("holiday", { operation: "commit", revision: draft, choices }))
      .status,
    409,
  );
  list = (await call("holiday", {
    operation: "commit",
    revision: list.revision,
    choices,
  })).list;
  assert(list.committed && list.updated_at);
  await db`set role anon`;
  assert.equal((await db`select * from holiday_ot`).length, 1);
  await db`reset role`;
  list = (await call("holiday", { operation: "edit", revision: list.revision }))
    .list;
  assert.equal(list.pending, true);
  await db`set role authenticated`;
  assert.equal((await db`select * from holiday_ot`)[0].pending, true);
  await db`reset role`;
  list = (await call("holiday", {
    operation: "commit",
    revision: list.revision,
    choices: { 3: "S" },
  })).list;
  list = (await call("holiday", {
    ...start,
    slot: 2,
    date: "2027-01-18",
    revision: list.revision,
  }))
    .list;
  assert.deepEqual(list.choices, {});
  assert.equal((await db`select * from holiday_ot`).length, 1);
  assert.deepEqual(await snapshot(), before);
  const publish = (message: string) =>
    call("assignment", { operation: "publish", message });
  assert.equal((await publish("  ")).status, 409);
  assert.equal((await publish("First")).board.message, "First");
  assert.equal((await publish("Second")).board.message, "Second");
  await db`set role anon`;
  const rows =
    await db`select message, (expires_at at time zone 'America/New_York')::time::text as midnight from ot_assignment`;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].midnight, "00:00:00");
  assert.equal(rows[0].message, "Second");
  await assert.rejects(db`delete from ot_assignment`, /permission denied/);
  await db`reset role`;
  await db`update ot_assignment set expires_at=now()-interval '1 second'`;
  await db`set role anon`;
  assert.equal((await db`select * from ot_assignment`).length, 0);
  await db`reset role`;
  assert.equal((await call("assignment", { operation: "clear" })).status, 200);
  assert.equal((await db`select * from ot_assignment`).length, 0);
  console.log("Holiday and assignment PostgreSQL, RLS and Edge checks passed");
} finally {
  await db.end();
}
