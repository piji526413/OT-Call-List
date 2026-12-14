import { connect } from "../_shared/db.ts";
const ALLOWED_ORIGIN = "https://piji526413.github.io";
const CLIENT_IDENTIFIER = "ot-admin-global";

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
      return respond(
        { error: "Origin not allowed" },
        403,
        origin,
      );
    }

    return new Response(null, {
      status: 204,
      headers: corsHeaders(origin),
    });
  }

  if (req.method !== "POST") {
    return respond(
      { error: "Method not allowed" },
      405,
      origin,
    );
  }

  if (origin && origin !== ALLOWED_ORIGIN) {
    return respond(
      { error: "Origin not allowed" },
      403,
      origin,
    );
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
    return respond(
      { error: "Request too large" },
      413,
      origin,
    );
  }

  let department: string;
  let pin: string;

  try {
    const rawBody = await req.text();

    if (new TextEncoder().encode(rawBody).length > 1024) {
      return respond(
        { error: "Request too large" },
        413,
        origin,
      );
    }

    const body = JSON.parse(rawBody);

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return respond(
        { error: "Invalid request" },
        400,
        origin,
      );
    }

    if (
      Object.keys(body).some(
        (key) => key !== "department" && key !== "pin",
      )
    ) {
      return respond(
        { error: "Unexpected request fields" },
        400,
        origin,
      );
    }

    if (
      body.department !== "CI" &&
      body.department !== "Painter"
    ) {
      return respond(
        { success: false, error: "Invalid department" },
        400,
        origin,
      );
    }

    if (
      typeof body.pin !== "string" ||
      !/^\d{4,72}$/.test(body.pin)
    ) {
      return respond(
        { success: false, error: "Invalid PIN format" },
        400,
        origin,
      );
    }

    department = body.department;
    pin = body.pin;
  } catch {
    return respond(
      { error: "Invalid request" },
      400,
      origin,
    );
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
      SELECT ot_private.new_job_pick(
        ${tokenHash}::text,
        ${department}::text,
        ${pin}::text,
        ${CLIENT_IDENTIFIER}::text
      ) AS result
    `;

    const result = rows[0]?.result as
      | Record<string, unknown>
      | undefined;

    if (!result || typeof result !== "object") {
      return respond(
        { success: false, error: "Invalid server response" },
        500,
        origin,
      );
    }

    if (result.success === true) {
      return respond(
        {
          success: true,
          department: result.department,
          employees_reset: result.employees_reset,
          adjustments_deleted: result.adjustments_deleted,
        },
        200,
        origin,
      );
    }

    if (result.error === "Too many failed attempts") {
      return respond(
        {
          success: false,
          error: "Too many attempts. Try again later.",
        },
        429,
        origin,
      );
    }

    if (result.error === "Incorrect administrator PIN") {
      return respond(
        {
          success: false,
          error: "Incorrect administrator PIN",
        },
        401,
        origin,
      );
    }

    return respond(
      { success: false, error: "Unable to complete New Job Pick" },
      500,
      origin,
    );
  } catch (error) {
    console.error(
      "New Job Pick operation failed",
      {
        name: error instanceof Error ? error.name : "Unknown",
        code: (error as { code?: string })?.code ?? "Unknown",
        unauthorized: (error as { message?: string })
          ?.message?.includes("Unauthorized") ?? false,
      },
    );

    const message = error instanceof Error ? error.message : "";

    if (message.includes("Unauthorized")) {
      return respond(
        { success: false, error: "Unauthorized" },
        401,
        origin,
      );
    }

    if (message.includes("Invalid department")) {
      return respond(
        { success: false, error: "Invalid department" },
        400,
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

    return respond(
      { success: false, error: "Unable to complete New Job Pick" },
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
