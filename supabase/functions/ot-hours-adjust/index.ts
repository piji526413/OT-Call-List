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
  body: Record<string, unknown>,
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
  const origin = req.headers.get("origin");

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

  const authorization = req.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";

  if (!/^[0-9a-f]{64}$/.test(token)) {
    return respond(
      { success: false, error: "Unauthorized" },
      401,
      origin,
    );
  }

  const lengthHeader = req.headers.get("content-length");

  if (lengthHeader && Number(lengthHeader) > 1024) {
    return respond({ error: "Request too large" }, 413, origin);
  }

  let employeeId: number;
  let adjustmentHours: number;

  try {
    const rawBody = await req.text();

    if (new TextEncoder().encode(rawBody).length > 1024) {
      return respond({ error: "Request too large" }, 413, origin);
    }

    const body = JSON.parse(rawBody);

    if (
      !body ||
      typeof body !== "object" ||
      !Number.isSafeInteger(body.employee_id) ||
      body.employee_id <= 0 ||
      !Number.isSafeInteger(body.adjustment_hours) ||
      body.adjustment_hours === 0
    ) {
      return respond(
        { error: "Invalid employee ID or adjustment amount" },
        400,
        origin,
      );
    }

    employeeId = body.employee_id;
    adjustmentHours = body.adjustment_hours;
  } catch {
    return respond({ error: "Invalid request" }, 400, origin);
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

    const result = await sql`
      SELECT ot_private.adjust_ot_hours(
        ${tokenHash},
        ${employeeId}::bigint,
        ${adjustmentHours}::bigint
      ) AS new_hours
    `;

    return respond(
      {
        success: true,
        employee_id: employeeId,
        adjustment_hours: adjustmentHours,
        new_hours: Number(result[0].new_hours),
      },
      200,
      origin,
    );
  } catch (error) {
    console.error("OT hours adjustment failed");

    const message = error instanceof Error ? error.message : "";

    if (message.includes("Unauthorized")) {
      return respond(
        { success: false, error: "Unauthorized" },
        401,
        origin,
      );
    }
    if (message.includes("An OT session is in progress")) {
      return respond(
        {
          success: false,
          error: "An OT session is in progress",
        },
        409,
        origin,
      );
    }
    if (
      message.includes("Employee not found or inactive") ||
      message.includes("Invalid employee ID") ||
      message.includes("Invalid adjustment amount") ||
      message.includes("Current OT hours unavailable") ||
      message.includes("OT hours cannot be negative")
    ) {
      return respond(
        { success: false, error: message },
        400,
        origin,
      );
    }

    return respond(
      { success: false, error: "Unable to adjust OT hours" },
      500,
      origin,
    );
  } finally {
    await sql.end();
  }
});
