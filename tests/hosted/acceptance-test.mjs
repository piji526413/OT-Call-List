// Static delivery and isolation checks only. Does not test API connectivity.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const js = execFileSync(process.execPath, ["tests/hosted/acceptance.mjs"], {
  maxBuffer: 5_000_000,
});
const { default: worker } = await import(
  "data:text/javascript;base64," + js.toString("base64")
);
const base = "https://mssoduthknkzaxizzptm.supabase.co";
const key = "sb_publishable_" + randomUUID();
const get = (path, value = key) =>
  worker.fetch(new Request("https://preview.invalid/" + path), {
    OTCS_STAGING_PUBLISHABLE_KEY: value,
  });
const home = await get("");
const html = await home.text();
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
assert.equal(new Set(ids).size, ids.length);
assert.equal(ids.filter((x) => x === "otRetry").length, 1);
assert(html.includes("OTCS-STAGING") && html.includes("./Local-100-logo.png"));
assert(
  home.headers.get("Content-Security-Policy").includes(
    "connect-src " + base + ";",
  ),
);
const cfg = await get("supabase-config.js");
assert.equal(cfg.headers.get("Cache-Control"), "no-store");
const source = await cfg.text();
assert(
  source.includes(base + "/rest/v1") &&
    source.includes(base + "/functions/v1") && source.includes(key),
);
assert.equal(
  (await get("supabase-config.js", "sb_secret_" + randomUUID())).status,
  503,
);
assert.equal((await get("rest/v1/employees")).status, 404);
assert.equal((await get("functions/v1/admin-login")).status, 404);
assert((await (await get("ot-call.js")).text()).includes('"Authorization"'));
console.log("Private preview configuration, IDs and routing passed");
