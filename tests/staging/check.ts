import assert from "node:assert/strict";
const base = "http://127.0.0.1:8000/";
const headers = { apikey: "local-test-only" };
const read = (table: string) => fetch(base + "rest/v1/" + table, { headers });
function send(route: string, body: object, auth = true) {
  return fetch(base + "functions/v1/ot-" + route, {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "application/json",
      ...(auth ? { authorization: "Bearer " + "f".repeat(64) } : {}),
    },
    body: JSON.stringify(body),
  });
}
for (let i = 0; i < 20; i++) {
  try {
    if ((await read("holiday_catalog")).ok) break;
  } catch { /* gateway startup */ }
  await new Promise((r) => setTimeout(r, 1000));
}
assert.equal((await fetch(base + "rest/v1/employees")).status, 401);
assert.equal(
  (await (await read("holiday_catalog?order=slot")).json()).length,
  11,
);
assert.equal((await (await read("employees")).json()).length, 3);
const start = { operation: "start", slot: 6, date: "2026-07-03" };
assert.equal((await send("holiday", start, false)).status, 401);
const { list } = await (await send("holiday", start)).json();
assert.equal(list.work_date, start.date);
assert.deepEqual(await (await read("holiday_ot")).json(), []);
const pending = await (await send("holiday", {
  operation: "save", revision: list.revision, choices: { 1: "P" },
})).json();
assert.equal((await (await read("holiday_ot")).json())[0].pending, true);
assert.equal(
  (await send("holiday", {
    operation: "commit",
    revision: pending.list.revision,
    choices: { 1: "P", 3: "S" },
  })).status,
  200,
);
assert.deepEqual((await (await read("holiday_ot")).json())[0].choices, {
  "1": "P",
  "3": "S",
});
const publish = { operation: "publish", message: "Synthetic assignment" };
assert.equal((await send("assignment", publish, false)).status, 401);
assert.equal((await send("assignment", publish)).status, 200);
assert.equal(
  (await (await read("ot_assignment")).json())[0].message,
  publish.message,
);
assert.equal((await send("assignment", { operation: "clear" })).status, 200);
assert.deepEqual(await (await read("ot_assignment")).json(), []);
console.log("Local Kong, PostgREST and Deno HTTP checks passed");
