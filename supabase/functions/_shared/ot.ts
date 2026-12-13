// deno-lint-ignore no-import-prefix -- Pin the same driver in standalone Edge bundles and isolated tests.
import postgres from "npm:postgres@3.4.7";

const origin = "https://piji526413.github.io";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const conflicts = [
  "Invalid holiday selection",
  "Invalid holiday transition",
  "Invalid assignment",
  "Invalid holiday or date",
  "List changed. Reload before editing",
  "Call already active",
  "Call already completed today",
  "Call is not active",
  "Select at least one action",
  "Employee no longer eligible",
  "Employee has already received an OT offer for this date",
  "Session not found or already completed",
  "OT session is not in progress",
  "Employee not found or inactive",
  "Employee outside call scope",
];
const validId = (n: unknown) =>
  typeof n === "number" && Number.isSafeInteger(n) && n > 0;
type Endpoint =
  | "holiday"
  | "assignment"
  | "start"
  | "status"
  | "action"
  | "complete"
  | "cancel";
export function verifiedHost(host: string) {
  // postgres.js omits SNI for IP literals. Require a single DNS host.
  if (
    host.length > 253 || !/^[a-z]/i.test(host.split(".").at(-1) || "") ||
    !host.split(".").every((label) =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)
    )
  ) {
    throw Error("Expected database DNS hostname");
  }
  return host;
}
function connect() {
  const env = (key: string) => {
    const value = Deno.env.get("OT_AUTH_DB_" + key);
    if (!value) throw Error("Configuration missing");
    return value;
  };
  return postgres({
    host: verifiedHost(env("HOST")),
    port: Number(Deno.env.get("OT_AUTH_DB_PORT") || 5432),
    username: env("USER"),
    password: env("PASSWORD"),
    database: env("NAME"),
    ssl: { rejectUnauthorized: true, ca: Deno.env.get("OT_AUTH_DB_CA") },
    prepare: false,
    max: 1,
    connect_timeout: 10,
  });
}
export function handler(endpoint: Endpoint, open = connect) {
  return async (req: Request) => {
    const fail = (status: number, error: string) =>
      Response.json({ success: false, error }, { status, headers });
    if (req.headers.has("origin") && req.headers.get("origin") !== origin) {
      return fail(403, "Origin not allowed");
    }
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    if (req.method !== "POST") return fail(405, "POST required");
    const token = req.headers.get("authorization")?.match(
      /^Bearer ([a-f0-9]{64})$/,
    )?.[1];
    if (!token) return fail(401, "Unauthorized");
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(token),
    );
    const hash = Array.from(
      new Uint8Array(digest),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
    let b;
    try {
      const raw = await req.text();
      if (
        raw.length >
          (endpoint === "holiday"
            ? 131072
            : endpoint === "assignment"
            ? 24576
            : 2048)
      ) return fail(413, "Request too large");
      b = JSON.parse(raw || "{}");
      if (!b || typeof b !== "object" || Array.isArray(b)) throw Error();
    } catch {
      return fail(400, "Invalid request");
    }
    const {
      session_id: s,
      employee_id: e,
      scope,
      response,
      tour_change: tc,
      operation,
    } = b;
    if (
      endpoint === "start" && !["CI", "Painter", "Combined"].includes(scope)
    ) return fail(400, "Invalid scope");
    if (
      !["status", "start", "holiday", "assignment"].includes(endpoint) &&
      !validId(s)
    ) {
      return fail(400, "Invalid session ID");
    }
    if (
      endpoint === "action" &&
      (!validId(e) || !["submit", "clear"].includes(operation) ||
        (operation === "submit" &&
          (!["P", "S", "C", "N/C"].includes(response) ||
            typeof tc !== "boolean")))
    ) {
      return fail(400, "Invalid selection");
    }
    let sql;
    try {
      sql = open();
      let data = {};
      switch (endpoint) {
        case "holiday":
          data = {
            list:
              (await sql`select ot_private.holiday_request(${hash},${
                sql.json(b)
              }::jsonb) as list`)[0].list,
          };
          break;
        case "assignment":
          data = {
            board:
              (await sql`select ot_private.assignment_request(${hash},${
                sql.json(b)
              }::jsonb) as board`)[0].board,
          };
          break;
        case "status":
          data =
            (await sql`select ot_private.ot_call_status(${hash}) as state`)[0]
              .state;
          break;
        case "start":
          data = {
            session_id: Number(
              (await sql`select ot_private.start_ot_session(${hash},${scope}) as id`)[
                0
              ].id,
            ),
          };
          break;
        case "cancel":
          await sql`select ot_private.cancel_ot_session(${hash},${s})`;
          break;
        case "complete":
          await sql`select ot_private.complete_ot_session(${hash},${s})`;
          break;
        case "action":
          if (operation === "clear") {
            await sql`select ot_private.clear_ot_action(${hash},${s},${e})`;
          } else {
            await sql`select ot_private.submit_ot_action(${hash},${s},${e},${response},${tc})`;
          }
      }
      return Response.json({ success: true, ...data }, { headers });
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (message === "Unauthorized") return fail(401, message);
      if (conflicts.includes(message)) return fail(409, message);
      return fail(500, "Unable to process call. Refresh to check status.");
    } finally {
      await sql?.end({ timeout: 2 });
    }
  };
}
