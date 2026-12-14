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
      return respond(
        { success: false, error: "Origin not allowed" },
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
      { success: false, error: "Method not allowed" },
      405,
      origin,
    );
  }

  if (origin && origin !== ALLOWED_ORIGIN) {
    return respond(
      { success: false, error: "Origin not allowed" },
      403,
      origin,
    );
  }

  const lengthHeader = req.headers.get("content-length");

  if (lengthHeader && Number(lengthHeader) > 2048) {
    return respond(
      { success: false, error: "Request too large" },
      413,
      origin,
    );
  }

  let token: unknown;
  let currentPin: unknown;
  let newPin: unknown;
  let confirmPin: unknown;

  try {
    const rawBody = await req.text();

    if (new TextEncoder().encode(rawBody).length > 2048) {
      return respond(
        { success: false, error: "Request too large" },
        413,
        origin,
      );
    }

    const body = JSON.parse(rawBody);

    token = body?.token;
    currentPin = body?.current_pin;
    newPin = body?.new_pin;
    confirmPin = body?.confirm_pin;
  } catch {
    return respond(
      { success: false, error: "Invalid request" },
      400,
      origin,
    );
  }

  if (
    typeof token !== "string" ||
    !/^[0-9a-f]{64}$/.test(token)
  ) {
    return respond(
      { success: false, error: "Unauthorized" },
      401,
      origin,
    );
  }

  if (
    typeof currentPin !== "string" ||
    !/^\d{4,72}$/.test(currentPin) ||
    typeof newPin !== "string" ||
    !/^\d{4,72}$/.test(newPin) ||
    typeof confirmPin !== "string" ||
    !/^\d{4,72}$/.test(confirmPin)
  ) {
    return respond(
      { success: false, error: "Invalid PIN format" },
      400,
      origin,
    );
  }

  if (newPin !== confirmPin) {
    return respond(
      {
        success: false,
        error: "New PIN and confirmation do not match",
      },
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
      SELECT ot_private.change_admin_pin(
        ${tokenHash}::text,
        ${currentPin}::text,
        ${newPin}::text
      ) AS result
    `;

    const result = rows[0]?.result;

    if (result?.success === true) {
      return respond(
        {
          success: true,
          message: "Administrator PIN changed successfully",
        },
        200,
        origin,
      );
    }

    if (result?.error === "Too many failed attempts") {
      return respond(
        { success: false, error: result.error },
        429,
        origin,
      );
    }

    if (result?.error === "Incorrect administrator PIN") {
      return respond(
        { success: false, error: result.error },
        401,
        origin,
      );
    }

    if (
      result?.error ===
        "New PIN must be different from current PIN"
    ) {
      return respond(
        { success: false, error: result.error },
        400,
        origin,
      );
    }

    return respond(
      {
        success: false,
        error: "Unable to change administrator PIN",
      },
      500,
      origin,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (message === "Unauthorized") {
      return respond(
        { success: false, error: "Unauthorized" },
        401,
        origin,
      );
    }

    if (message === "An OT session is in progress") {
      return respond(
        {
          success: false,
          error: "An OT session is in progress",
        },
        409,
        origin,
      );
    }

    if (message === "Invalid PIN format") {
      return respond(
        { success: false, error: "Invalid PIN format" },
        400,
        origin,
      );
    }

    console.error("Admin PIN change failed", {
      errorType: error instanceof Error ? error.name : typeof error,
      errorCode: (error as { code?: string })?.code ??
        "UNKNOWN",
    });

    return respond(
      {
        success: false,
        error: "PIN change service unavailable",
      },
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
