import { connect } from "../_shared/db.ts";
import postgres from "npm:postgres@3.4.7";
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

  if (lengthHeader && Number(lengthHeader) > 2048) {
    return respond({ error: "Request too large" }, 413, origin);
  }

  let employeeName: string;
  let seniorityNumber: number;
  let department: string;
  let prepBoothQualified: boolean;

  try {
    const rawBody = await req.text();

    if (new TextEncoder().encode(rawBody).length > 2048) {
      return respond({ error: "Request too large" }, 413, origin);
    }

    const body = JSON.parse(rawBody);

    if (
      !body || typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return respond({ error: "Invalid request" }, 400, origin);
    }

    if (
      typeof body.employee_name !== "string" ||
      body.employee_name.trim().length === 0 ||
      body.employee_name.trim().length > 150 ||
      !Number.isSafeInteger(body.seniority_number) ||
      body.seniority_number <= 0 ||
      !["CI", "Painter", "CTA"].includes(body.department) ||
      typeof body.prep_booth_qualified !== "boolean"
    ) {
      return respond(
        { error: "Invalid employee information" },
        400,
        origin,
      );
    }

    employeeName = body.employee_name.trim();
    seniorityNumber = body.seniority_number;
    department = body.department;
    prepBoothQualified = body.prep_booth_qualified;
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
      SELECT ot_private.add_employee(
        ${tokenHash},
        ${employeeName},
        ${seniorityNumber}::bigint,
        ${department},
        ${prepBoothQualified}
      ) AS employee_id
    `;

    return respond(
      {
        success: true,
        employee_id: Number(result[0].employee_id),
        employee_name: employeeName,
        seniority_number: seniorityNumber,
        department,
        prep_booth_qualified: prepBoothQualified,
        current_ot_hours: 0,
      },
      200,
      origin,
    );
  } catch (error) {
    console.error("Employee creation failed");

    const message = error instanceof Error ? error.message : "";
    if (
      error instanceof postgres.PostgresError &&
      error.code === "23505" &&
      error.constraint_name ===
        "employees_active_dept_seniority_unique"
    ) {
      return respond(
        {
          success: false,
          error: "Seniority number already exists in this department.",
        },
        409,
        origin,
      );
    }

    if (message.includes("Unauthorized")) {
      return respond(
        { success: false, error: "Unauthorized" },
        401,
        origin,
      );
    }

    if (
      message.includes("Invalid employee name") ||
      message.includes("Invalid seniority number") ||
      message.includes("Invalid department")
    ) {
      return respond(
        { success: false, error: message },
        400,
        origin,
      );
    }

    return respond(
      { success: false, error: "Unable to add employee" },
      500,
      origin,
    );
  } finally {
    await sql.end();
  }
});
