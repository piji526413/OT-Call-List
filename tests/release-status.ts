import assert from "node:assert/strict";
import { publicStatus } from "../supabase/functions/ot-public-status/handler.ts";
const origin = "https://piji526413.github.io";
const expected = { today: "2026-12-10", completed: false, inProgress: true };
let reads = 0;
const h = publicStatus(async () => {
  reads++;
  return { ...expected, id: 123 };
});
const req = (method = "POST", site = origin, apikey = "test") =>
  new Request("https://test.invalid", {
    method,
    headers: { origin: site, apikey },
  });
assert.equal((await h(req("OPTIONS"))).status, 204);
assert.equal((await h(req("GET"))).status, 405);
assert.equal((await h(req("POST", "https://foreign.invalid"))).status, 403);
assert.equal((await h(req("POST", origin, ""))).status, 401);
assert.equal(reads, 0);
const response = await h(req());
assert.equal(response.headers.get("cache-control"), "no-store");
assert.deepEqual(await response.json(), expected);
assert.equal((await publicStatus(async () => ({}))(req())).status, 503);
assert.equal(
  (await publicStatus(async () => {
    throw Error("offline");
  })(req())).status,
  503,
);
console.log(
  "Public status projection, origin, preflight and failure checks passed",
);
