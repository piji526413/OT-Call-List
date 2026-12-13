// Staging only. PostgreSQL bootstrap credentials are injected by the Edge runtime.
// deno-lint-ignore no-import-prefix -- Match the development driver.
import postgres from "npm:postgres@3.4.7";
import { handler } from "../../supabase/functions/_shared/ot.ts";
const origin = "https://piji526413.github.io";
const ref = "mssoduthknkzaxizzptm";
function open() {
  const url = Deno.env.get("SUPABASE_DB_URL");
  if (
    !url ||
    Deno.env.get("SUPABASE_URL") !== "https://" + ref + ".supabase.co" ||
    !url.includes(ref)
  ) throw Error("Wrong environment");
  const db = postgres(url, {
    max: 1,
    prepare: false,
    connect_timeout: 8,
    ssl: { rejectUnauthorized: true },
  });
  // Handlers only issue a single parameterized query per operation.
  const scoped = (
    parts: TemplateStringsArray,
    ...args: postgres.SerializableParameter<never>[]
  ) =>
    db.begin(async (sql) => {
      await sql`set local role ot_auth_backend`;
      return await sql(parts, ...args);
    });
  return Object.assign(scoped, {
    json: db.json,
    end: db.end,
  }) as unknown as typeof db;
}
type Endpoint = Parameters<typeof handler>[0];
export function serveOT(name: Endpoint) {
  Deno.serve(handler(name, open));
}
export function serveAdmin(name: string) {
  Deno.serve(async (req) => {
    const headers = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers":
        "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Cache-Control": "no-store",
      "Vary": "Origin",
    };
    const reply = (status: number, body: unknown) =>
      Response.json(body, { status, headers });
    if (req.headers.has("origin") && req.headers.get("origin") !== origin) {
      return reply(403, { success: false });
    }
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    if (req.method !== "POST") return reply(405, { success: false });
    let db;
    try {
      const raw = await req.text();
      if (raw.length > 4096) return reply(413, { success: false });
      const b = JSON.parse(raw);
      if (!b || Array.isArray(b) || typeof b !== "object") {
        return reply(400, { success: false });
      }
      const token =
        ["admin-change-pin", "admin-validate", "admin-logout"].includes(name)
          ? b.token
          : req.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)
            ?.[1];
      delete b.token;
      if (
        name !== "admin-login" &&
        (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token))
      ) return reply(401, { success: false, error: "Unauthorized" });
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(token || ""),
      );
      const hash = Array.from(
        new Uint8Array(digest),
        (x) => x.toString(16).padStart(2, "0"),
      ).join("");
      db = open();
      const [row] = await db`select ot_private.admin_request(${name},${
        db.json(b)
      }::jsonb,${hash}) as result`;
      const result = row.result;
      return reply(
        result.error === "Unauthorized"
          ? 401
          : result.success === false
          ? 409
          : 200,
        result,
      );
    } catch (e) {
      const invalid = e instanceof SyntaxError ||
        e instanceof postgres.PostgresError &&
          ["22", "23", "P0"].includes(e.code.slice(0, 2));
      return reply(invalid ? 400 : 500, {
        success: false,
        error: invalid ? "Invalid request" : "Staging request failed",
      });
    } finally {
      await db?.end({ timeout: 2 });
    }
  });
}
