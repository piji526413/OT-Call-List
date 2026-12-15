import { prepare, validationClient } from "../release/v8/prepare.mjs";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes } from "node:crypto";
const secret = randomBytes(32);
const encode = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const make = (changes = {}) => {
  const value = encode({ alg: "HS256" }) + "." +
    encode({
      iss: "supabase",
      role: "anon",
      ref: "zlwjqgdleetuliyroevp",
      exp: Math.floor(Date.now() / 1000) + 300,
      ...changes,
    });
  return value + "." +
    createHmac("sha256", secret).update(value).digest("base64url");
};
const source = readFileSync("admin-auth.js", "utf8");
for (
  const invalid of [
    "",
    make({ role: "service_role" }),
    make({ exp: 0 }),
    make({ ref: "other" }),
    make({ sub: "person" }),
  ]
) assert.throws(() => validationClient(source, invalid));
const jwt = make();
const dir = join(mkdtempSync(join(tmpdir(), "release-")), "candidate");
prepare(dir, jwt);
const read = (path) => readFileSync(join(dir, path), "utf8");
const validator = read("supabase/functions/admin-validate/index.ts");
const digest = createHash("sha256").update(jwt).digest("hex");
assert.ok(validator.includes(digest) && !validator.includes(jwt));
assert.ok(validator.includes("is_admin_session_valid"));
assert.ok(validator.indexOf(digest) < validator.indexOf("await req.text()"));
const config = read("supabase/config.toml");
assert.match(config, /\[functions.admin-validate\]\s+verify_jwt = true/);
assert.equal(config.match(/verify_jwt = true/g).length, 1);
assert.equal(config.match(/verify_jwt = false/g).length, 17);
const routes = readdirSync(join(dir, "supabase/functions")).filter((f) =>
  f !== "_shared"
);
assert.equal(routes.length, 18);
for (const route of routes) {
  assert.ok(config.includes("[functions." + route + "]"));
  assert.ok(read("supabase/functions/" + route + "/index.ts"));
}
assert.equal(readdirSync(join(dir, "supabase/migrations")).length, 5);
assert.equal(readdirSync(join(dir, "pages")).length, 14);
const token = "b".repeat(64);
let valid = true;
const ctx = createContext({
  SUPABASE_FUNCTIONS_URL: "https://test.invalid",
  SUPABASE_PUBLISHABLE_KEY: "test",
  window: { dispatchEvent() {} },
  Event,
  fetch: async (url, opts) => {
    if (url.endsWith("/admin-login")) {
      assert.equal(opts.headers.Authorization, undefined);
      return Response.json({ success: true, token, expires_in: 28800 });
    }
    assert.equal(url, "https://test.invalid/admin-validate");
    assert.equal(opts.headers.apikey, "test");
    assert.equal(opts.headers.Authorization, "Bearer " + jwt);
    assert.deepEqual(JSON.parse(opts.body), { token });
    return Response.json({ valid }, { status: valid ? 200 : 401 });
  },
});
runInContext(read("pages/admin-auth.js"), ctx);
assert.equal(await ctx.adminLogin("1234"), true);
assert.equal(await ctx.validateAdminSession(), true);
valid = false;
assert.equal(await ctx.validateAdminSession(), false);
assert.equal(ctx.getAdminToken(), null);
console.log(
  "Offline release package and validation header/opaque session checks passed",
);
