// Offline test of the parity checker, not evidence of live gateway behavior.
import { verifyStaging } from "./hosted/gateway-parity.mjs";
import assert from "node:assert/strict";
const token = "fixture." +
  Buffer.from(
    JSON.stringify({
      ref: "mssoduthknkzaxizzptm",
      role: "anon",
      exp: 4102444800,
    }),
  ).toString("base64url") + ".fixture";
const input = {
  apikey: "sb_publishable_example",
  anon: token,
  valid: "1".repeat(64),
  expired: "2".repeat(64),
  revoked: "3".repeat(64),
};
const fake = (gateway, acceptExpired = false) => async (url, opts) => {
  assert.equal(new URL(url).host, "mssoduthknkzaxizzptm.supabase.co");
  assert.equal(opts.redirect, "error");
  const headers = {
    "access-control-allow-origin": opts.headers.Origin,
    "access-control-allow-headers": "Authorization, apikey, content-type",
  };
  if (opts.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }
  if (gateway && opts.headers.Authorization !== "Bearer " + token) {
    return Response.json({ error: "gateway" }, { status: 401 });
  }
  const session = JSON.parse(opts.body).token;
  const valid = session === input.valid ||
    (acceptExpired && session === input.expired);
  return Response.json({ valid }, { status: valid ? 200 : 401, headers });
};
await verifyStaging(input, fake(true));
await assert.rejects(verifyStaging(input, fake(false)));
await assert.rejects(verifyStaging(input, fake(true, true)));
console.log(
  "Offline checker distinguishes JWT-off, invalid session acceptance and expected contracts",
);
