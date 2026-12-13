// deno-lint-ignore no-import-prefix -- Pin the same driver in standalone Edge bundles and isolated tests.
import postgres from "npm:postgres@3.4.7";
import assert from "node:assert/strict";
import { handler } from "../supabase/functions/_shared/ot.ts";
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
} finally {
  await db.end();
}
