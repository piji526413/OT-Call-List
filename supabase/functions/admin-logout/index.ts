import { connect } from "../_shared/db.ts";
const ALLOWED_ORIGIN = "https://piji526413.github.io";

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN
      ? ALLOWED_ORIGIN
      : "null",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "content-type, apikey, authorization, x-client-info",
    "Vary": "Origin",
    "Cache-Control": "no-store",
  };
}

function respond(
  body: object,
  status: number,
  origin: string | null,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json",
    },
  });
}

async function hashToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", data);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request): Promise<Response> => {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    if (origin !== ALLOWED_ORIGIN) {
      return respond({ error: "Origin not allowed" }, 403, origin);
    }

    return new Response(null, {
      status: 204,
      headers: corsHeaders(origin),
    });
  }

  if (req.method !== "POST") {
    return respond({ error: "Method not allowed" }, 405, origin);
  }

  if (origin && origin !== ALLOWED_ORIGIN) {
    return respond({ error: "Origin not allowed" }, 403, origin);
  }

  const lengthHeader = req.headers.get("content-length");

  if (lengthHeader && Number(lengthHeader) > 1024) {
    return respond({ error: "Request too large" }, 413, origin);
  }

  let token: unknown;

  try {
    const rawBody = await req.text();

    if (new TextEncoder().encode(rawBody).length > 1024) {
      return respond({ error: "Request too large" }, 413, origin);
    }

    const body = JSON.parse(rawBody);
    token = body?.token;
  } catch {
    return respond({ error: "Invalid request" }, 400, origin);
  }

  if (
    typeof token !== "string" ||
    !/^[0-9a-f]{64}$/.test(token)
  ) {
    return respond({ error: "Unauthorized" }, 401, origin);
  }

  let sql;
  try {
    if (!Deno.env.get("OT_AUTH_DB_PORT")) throw Error("Port required");
    sql = connect();
  } catch {
    return respond({ error: "Server configuration error" }, 500, origin);
  }

  try {
    const tokenHash = await hashToken(token);

    const rows = await sql`
      SELECT ot_private.revoke_admin_session(
        ${tokenHash}
      ) AS revoked
    `;

    const revoked = rows[0]?.revoked === true;

    return respond(
      { success: true, revoked },
      200,
      origin,
    );
  } catch (error) {
    console.error("Admin logout failure");

    return respond(
      { error: "Logout service unavailable" },
      500,
      origin,
    );
  } finally {
    try {
      await sql.end({ timeout: 1 });
    } catch {
      console.error("Database connection cleanup failed");
    }
  }
});
