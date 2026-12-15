import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const db = new PGlite();
const run = async (sql) => (await db.query(sql)).rows;
const first = async (sql) => Object.values((await run(sql))[0])[0];
const rpc = (name, args = "") =>
  first(
    "select ot_private." + name + "('test'" + (args ? "," + args : "") + ")",
  );
const start = (scope) => rpc("start_ot_session", "'" + scope + "'");
const save = (sid, id, a, tc = false) =>
  rpc("submit_ot_action", sid + "," + id + ",'" + a + "'," + tc);
const complete = (sid) => rpc("complete_ot_session", sid);
const migration = await readFile(
  "supabase/migrations/20261213000100_regular_ot.sql",
  "utf8",
);
try {
  await db.exec(await readFile("tests/fixture.sql", "utf8"));
  await db.exec(`insert into employees(id,department) values(1,'CI'),(2,'Painter'),(3,'CI'),(4,'CTA'),(5,'CI');
 update employees set active=false where id=5;
 insert into ot_history values(3,current_date-10,73,91);`);
  await db.exec(migration);
  await db.exec(await readFile("supabase/migrations/20261215000100_completion_snapshots.sql","utf8"));
  const untouched = () =>
    run(
      "select e.*,e.xmin::text as emp_version,h.*,h.xmin::text as hist_version from employees e join ot_history h on h.employee_id=e.id where e.id=3 and h.snapshot_date=current_date-10",
    );
  const before = await untouched();
  await assert.rejects(
    first("select ot_private.ot_call_status('bad')"),
    /Unauthorized/,
  );
  await db.exec("set role anon");
  await assert.rejects(rpc("ot_call_status"), /permission denied/);
  await db.exec("reset role;set role ot_auth_backend");
  let id = await start("CI");
  await assert.rejects(start("Painter"), /already active/);
  await assert.rejects(save(id, 2, "P"), /scope/);
  await assert.rejects(save(id, 5, "P"), /inactive/);
  await assert.rejects(complete(id), /at least/);
  await save(id, 1, "P");
  await rpc("clear_ot_action", id + ",1");
  await assert.rejects(complete(id), /at least/);
  await save(id, 1, "C");
  await save(id, 4, "P", true);
  await rpc("cancel_ot_session", id);
  id = await start("Painter");
  await assert.rejects(save(id, 1, "P"), /scope/);
  await save(id, 2, "S");
  await save(id, 4, "C");
  await rpc("cancel_ot_session", id);
  id = await start("Combined");
  await db.exec("reset role");
  const today = await first(
    "select (now() at time zone 'America/New_York')::date::text",
  );
  assert.equal((await rpc("ot_call_status")).active.date, today);
  await run(
    "update ot_sessions set session_date=session_date-1 where id=" + id,
  );
  await save(id, 1, "P");
  await save(id, 1, "C", true);
  await save(id, 2, "N/C");
  await save(id, 4, "S", true);
  await db.exec(
    "grant select on ot_history_display to anon,authenticated; set role anon",
  );
  assert.equal(await first("select count(*) from ot_calls"), 0);
  assert.equal(await first("select count(*) from ot_sessions"), 0);
  await assert.rejects(
    run("update employees set ci_ot_hours=1"),
    /permission denied/,
  );
  await db.exec("reset role");
  const pending = (await rpc("ot_call_status")).active.actions;
  assert.equal(pending.length, 3);
  assert.equal(pending.find((a) => a.employee_id === 1).tour_change, true);
  await complete(id);
  assert.equal((await rpc("ot_call_status")).completed, false);
  assert.equal(
    await first("select count(*) from ot_history where employee_id=4"),
    0,
  );
  assert.equal(
    await first(
      "select hours_changed from ot_calls where employee_id=4 and tour_change",
    ),
    0,
  );
  assert.equal(
    await first(
      "select ci_ot_hours+painter_ot_hours from employees where id=4",
    ),
    0,
  );
  assert.deepEqual(await untouched(), before);
  await db.exec(
    "insert into ot_history values(5,current_date,8,0);set role authenticated",
  );
  assert.equal(
    await first("select count(*) from ot_history_display where employee_id=5"),
    0,
  );
  assert.equal(await first("select count(*) from ot_calls"), 3);
  await db.exec("reset role");
  assert.equal(
    await first("select count(*) from ot_history where employee_id=3"),
    2,
  );
  assert.equal(
    await first(
      "select action from ot_history_display where employee_id=1 and snapshot_date=(now() at time zone 'America/New_York')::date-1",
    ),
    "C",
  );
  assert.equal(
    await first("select action from ot_history_display where employee_id=2"),
    null,
  );
  assert.equal(
    await first("select painter_ot_hours from employees where id=2"),
    0,
  );
  assert.equal(await first("select ci_ot_hours from employees where id=1"), 8);
  await assert.rejects(rpc("cancel_ot_session", id), /already completed/);
  await assert.rejects(complete(id), /not active/);
  id = await start("Combined");
  await run(
    "update ot_sessions set session_date=session_date-1 where id=" + id,
  );
  await assert.rejects(save(id, 2, "S"), /already received/);
  await run(
    "update ot_sessions set session_date=session_date+1 where id=" + id,
  );
  await save(id, 2, "S");
  await complete(id);
  assert.equal((await rpc("ot_call_status")).completed, true);
  for (const scope of ["CI", "Painter", "Combined"])
    await assert.rejects(start(scope), /completed today/);
  await assert.rejects(
    run(
      "insert into ot_sessions(session_date,status) select max(session_date),'completed' from ot_sessions",
    ),
    /regular_ot_completed_day/,
  );
  assert.equal(
    await first("select painter_ot_hours from employees where id=2"),
    8,
  );
  assert.equal((await rpc("ot_call_status")).active, null);
  console.log("Database checks passed");
} finally {
  await db.close();
}
