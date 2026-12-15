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
  const run = (f) => apply("release/v8/cutover/" + f);
  const rows = async (sql) => (await db.query(sql)).rows;
  const denied = async (fn, regex) => {
    await db.exec("savepoint bad");
    await assert.rejects(fn(), regex);
    await db.exec("rollback to bad; release bad");
  };
  await db.exec(`
 insert into employees(employee_name,seniority_number,department,active) select 'Synthetic '||i,i,'CI',i<5 from generate_series(3,10)i;
 insert into ot_private.ot_hour_adjustments(employee_id,department,adjustment_hours,previous_hours,new_hours)
 select 1,'CI',1,i,i+1 from generate_series(0,3)i;
 update employees set ci_ot_hours=4 where id=1;`);
  await run("01_inputs");
  await db.exec(`
 insert into expected_test select id,active,encode(sha256(convert_to(to_jsonb(e)::text,'UTF8')),'hex') from public.employees e;
 insert into expected_adjustment select id,employee_id,encode(sha256(convert_to(to_jsonb(a)::text,'UTF8')),'hex') from ot_private.ot_hour_adjustments a;
 insert into roster values ('a','Alpha','CI',1,true,8),('b','Beta','CI',2,false,10),('c','Gamma','CI',3,false,16),
 ('d','Delta','Painter',1,false,16),('e','Echo','Painter',2,false,2),('f','Foxtrot','CTA',1,false,0);
 insert into controls values ('CI',3,1,34),('Painter',2,0,18),('CTA',1,0,0);
 insert into dec14(scope,started,finished,offers,awards) values ('Combined','2026-12-14 16:00-05','2026-12-14 17:00-05',5,3);
 insert into dec14_detail values ('a','P',true,16),('b','N/C',false,10),('c','NONE',false,16),
 ('d','S',false,24),('e','C',false,10),('f','P',false,0);`);
  await denied(async () => {
    await db.exec(
      "update expected_test set fingerprint=repeat('0',64) where id=1",
    );
    await run("02_roster");
  }, /inventory/);
  await denied(
    () => db.exec("insert into roster values ('z','Z','CTA',2,true,1)"),
    /check constraint/,
  );
  await denied(
    () => db.exec("insert into roster values ('z','Z','CI',1,false,8)"),
    /duplicate/,
  );
  // Deliberately use a post-call 16 as opening for a worker whose true opening was 8.
  await denied(async () => {
    await db.exec(
      "update roster set opening=16 where ref='a'; update controls set opening_total=42 where department='CI'",
    );
    await run("02_roster");
    await run("03_dec14");
  }, /closing/);
  assert.equal(
    await scalar("select count(*)::int from public.employees where active"),
    7,
  );
  await run("02_roster");
  await denied(async () => {
    await db.exec("update dec14_detail set closing=8 where ref='a'");
    await run("03_dec14");
  }, /closing/);
  await denied(async () => {
    await db.exec("update dec14 set scope='CI'");
    await run("03_dec14");
  }, /scope/);
  await run("03_dec14");
  await denied(() => run("03_dec14"), /already imported/);
  await run("04_check");
  await db.exec("commit");
  assert.equal(
    await scalar("select count(*)::int from employees where not active"),
    13,
  );
  assert.equal(
    await scalar("select count(*)::int from ot_private.ot_hour_adjustments"),
    4,
  );
  assert.equal(
    await scalar("select sum(hours_changed)::int from ot_calls"),
    24,
  );
  // Evaluate the installed status query at the New York midnight boundary.
  // Only replace its clock in this disposable query, never the installed function.
  const statusSQL = await scalar(
    "select prosrc from pg_proc where oid='ot_private.public_call_status()'::regprocedure",
  );
  const at = (instant) =>
    scalar(
      statusSQL.replace(
        "statement_timestamp()",
        "timestamptz '" + instant + "'",
      ),
    );
  assert.deepEqual(await at("2026-12-15 04:59:59+00"), {
    today: "2026-12-14",
    completed: true,
    inProgress: false,
  });
  const nextDay = await at("2026-12-15 05:00:00+00");
  assert.deepEqual(nextDay, {
    today: "2026-12-15",
    completed: false,
    inProgress: false,
  });
  await db.exec("set role anon");
  const roster = await rows(
    "select * from employees order by seniority_number",
  );
  assert.equal(roster.length, 6);
  const calls = await rows(
    "select employee_id,response,tour_change from ot_calls",
  );
  const snapshots = await rows(
    "select employee_id,snapshot_date::text,ci_ot_hours,painter_ot_hours from ot_history",
  );
  const sessions = await rows("select session_date::text from ot_sessions");
  assert.deepEqual(sessions, [{ session_date: "2026-12-14" }]);
  assert.equal(calls.length, 5);
  assert.equal(snapshots.length, 5);
  assert.equal(await scalar("select count(*)::int from ot_history_display"), 5);
  console.log(
    "Migrations, preservation, RLS, balanced import and duplicate rejection passed",
  );
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const p = await browser.newPage({ serviceWorkers: "block" });
    await p.clock.install({ time: new Date("2026-12-15T15:00:00Z") });
    await p.route("**/*", async (route) => {
      const url = new URL(route.request().url()),
        file = url.pathname.split("/").pop();
      if (url.host !== "test.invalid") return route.abort();
      const send = (json) => route.fulfill({ json });
      if (file === "supabase-config.js") {
        return route.fulfill({
          contentType: "text/javascript",
          body:
            'const SUPABASE_REST_URL="/rest",SUPABASE_FUNCTIONS_URL="/functions",SUPABASE_PUBLISHABLE_KEY="fake"',
        });
      }
      if (/^[\w.-]+\.(js|html|css|png|jpg)$/.test(file)) {
        return route.fulfill({ path: file });
      }
      if (file === "employees") {
        return send(
          url.searchParams.has("ot_history.limit")
            ? roster.map((e) => ({
              id: e.id,
              ot_history: snapshots.filter((h) => h.employee_id === e.id),
            }))
            : roster,
        );
      }
      if (file === "ot_sessions") {
        return send([{ ...sessions[0], ot_calls: calls }]);
      }
      if (file === "ot-public-status") {
        return send(nextDay);
      }
      if (file === "holiday_catalog") {
        return send(
          JSON.parse(await readFile("tests/holidays.json", "utf8")).map((
            name,
            i,
          ) => ({ slot: i + 1, name })),
        );
      }
      return send([]);
    });
    await p.goto("https://test.invalid/index.html");
    await p.waitForSelector("#callButton:enabled", { timeout: 5000 });
    const cells = (selector) =>
      p.locator(selector).evaluateAll((rs) =>
        rs.map((r) => Array.from(r.cells, (c) => c.textContent))
      );
    assert.deepEqual((await cells("#ciTable tr")).map((r) => r.slice(1, 3)), [
      ["Beta", "10"],
      ["Alpha", "16"],
      ["Gamma", "16"],
    ]);
    assert.deepEqual(
      (await cells("#painterTable tr")).map((r) => r.slice(1, 3)),
      [["Echo", "10"], ["Delta", "24"]],
    );
    await p.click("nav button:nth-child(2)");
    await p.waitForSelector("#otHistory .action-p", { timeout: 5000 });
    assert.equal(await p.getByText("12/14/26", { exact: true }).count(), 3);
    assert.deepEqual(await cells("#otHistory tbody tr"), [
      ["1", "Alpha*", "16", "16", "P"],
      ["2", "Beta", "10", "10", ""],
      ["3", "Gamma", "16", "16", ""],
      ["1", "Delta", "24", "24", "S"],
      ["2", "Echo", "10", "10", "C"],
      ["Foxtrot", "P"],
    ]);
    console.log(
      "Version 8 browser: Dec 14 exact history, CTA, prep, Dec 15 rankings and Call passed",
    );
  } finally {
    await browser.close();
  }
} catch (e) {
  console.error(e.message, e.where || "");
  process.exitCode = 1;
} finally {
  await db.close();
}
