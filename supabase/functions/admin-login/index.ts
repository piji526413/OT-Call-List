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

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hashToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(new Uint8Array(digest));
}

Deno.serve(async (req: Request): Promise<Response> => {
  const origin = req.headers.get("Origin");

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

  const lengthHeader = req.headers.get("content-length");
  if (lengthHeader && Number(lengthHeader) > 1024) {
    return respond(
      { error: "Request too large" },
      413,
      origin,
    );
  }

  let pin: unknown;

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
    pin = body?.pin;
  } catch {
    return respond(
      { error: "Invalid request" },
      400,
      origin,
    );
  }

  if (typeof pin !== "string" || !/^\d{4,72}$/.test(pin)) {
    return respond(
      { error: "Invalid PIN format" },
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
    const result = await sql.begin(async (tx) => {
      // Serialize login attempts across all requests.
      await tx`
        SELECT pg_advisory_xact_lock(826410, 1)
          AS locked
      `;

      // Check global five-failure limit.
      const blockedRows = await tx`
        SELECT ot_private.is_login_blocked(
          ${CLIENT_IDENTIFIER}
        ) AS blocked
      `;

      if (blockedRows[0]?.blocked === true) {
        return { kind: "blocked" };
      }

      // Verify the administrator PIN.
      const verifiedRows = await tx`
        SELECT ot_private.verify_admin_password(
          ${pin}
        ) AS valid
      `;

      const valid = verifiedRows[0]?.valid === true;

      // Record the attempt.
      await tx`
        INSERT INTO ot_private.admin_login_attempts
          (client_identifier, successful)
        VALUES (
          ${CLIENT_IDENTIFIER},
          ${valid}
        )
      `;

      if (!valid) {
        return { kind: "invalid" };
      }

      // Generate a random session token.
      const randomBytes = crypto.getRandomValues(
        new Uint8Array(32),
      );

      const token = bytesToHex(randomBytes);
      const tokenHash = await hashToken(token);

      // Create an eight-hour administrator session.
      await tx`
        INSERT INTO ot_private.admin_sessions
          (token_hash, expires_at)
        VALUES (
          ${tokenHash},
          NOW() + INTERVAL '8 hours'
        )
      `;

      return {
        kind: "success",
        token,
      };
    });

    if (result.kind === "blocked") {
      return respond(
        { error: "Too many attempts. Try again later." },
        429,
        origin,
      );
    }

    if (result.kind === "invalid") {
      return respond(
        { error: "Invalid PIN" },
        401,
        origin,
      );
    }

    return respond(
      {
        success: true,
        token: result.token,
        expires_in: 28800,
      },
      200,
      origin,
    );
  } catch (error) {
    console.error("Admin login failure");

    return respond(
      { error: "Login service unavailable" },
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
