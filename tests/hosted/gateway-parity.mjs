// No deployment or login. Supply isolated staging fixtures in memory only.
// Never pass credentials as CLI arguments or print request or response bodies.
import assert from "node:assert/strict";
const ref = "mssoduthknkzaxizzptm";
const endpoint = "https://" + ref + ".supabase.co/functions/v1/admin-validate";
const origin = "https://otcs-staging-acceptance.funsquid8192.chatgpt.site";

export async function verifyStaging(
  { apikey, anon, valid, expired, revoked },
  request = fetch,
) {
  if (!/^sb_publishable_[\w-]+$/.test(apikey)) {
    throw Error("Expected staging publishable key");
  }
  let claims;
  try {
    claims = JSON.parse(Buffer.from(anon.split(".")[1], "base64url"));
  } catch {
    throw Error("Staging anon JWT required");
  }
  if (
    claims.ref !== ref || claims.role !== "anon" ||
    claims.exp * 1000 <= Date.now()
  ) throw Error("Wrong gateway fixture");
  const fixtures = [valid, expired, revoked];
  if (
    new Set(fixtures).size !== 3 ||
    !fixtures.every((t) => /^[a-f0-9]{64}$/.test(t))
  ) throw Error("Three distinct staging sessions required");
  const options = await request(endpoint, {
    method: "OPTIONS",
    headers: {
      Origin: origin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "apikey, authorization, content-type",
    },
    redirect: "error",
  });
  assert.equal(options.status, 204);
  const allowed =
    options.headers.get("access-control-allow-headers")?.toLowerCase().split(
      /,\s*/,
    ) || [];
  for (const key of ["apikey", "authorization", "content-type"]) {
    assert.ok(allowed.includes(key));
  }
  assert.equal(options.headers.get("access-control-allow-origin"), origin);
  const check = async (bearer, token, expected, gateway = false) => {
    const headers = {
      Origin: origin,
      apikey,
      "Content-Type": "application/json",
    };
    if (bearer) headers.Authorization = "Bearer " + bearer;
    const res = await request(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ token }),
      redirect: "error",
      cache: "no-store",
    });
    assert.equal(res.status, expected);
    const body = await res.json();
    if (gateway) assert.ok(body.valid === undefined);
    else {
      assert.equal(res.headers.get("access-control-allow-origin"), origin);
      assert.ok(body.valid === (expected === 200));
    }
  };
  await check(anon, valid, 200);
  await check(null, valid, 401, true);
  await check("invalid", valid, 401, true);
  for (const token of [expired, revoked, "invalid"]) {
    await check(anon, token, 401);
  }
}
