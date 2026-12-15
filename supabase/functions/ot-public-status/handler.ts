import { connect } from "../_shared/db.ts";

const origin = "https://piji526413.github.io";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};

async function readStatus() {
  const db = connect();
  try {
    const [row] = await db`select ot_private.public_call_status() as state`;
    return row.state;
  } finally {
    await db.end({ timeout: 1 });
  }
}

export function publicStatus(read = readStatus) {
  return async (req: Request) => {
    const reply = (status: number, body = {}) =>
      Response.json(body, { status, headers });
    if (req.headers.get("origin") !== origin) return reply(403);
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    if (req.method !== "POST") return reply(405);
    if (!req.headers.get("apikey")) return reply(401);
    try {
      const { today, completed, inProgress } = await read();
      if (
        typeof today !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(today) ||
        typeof completed !== "boolean" || typeof inProgress !== "boolean"
      ) return reply(503);
      return reply(200, { today, completed, inProgress });
    } catch {
      return reply(503);
    }
  };
}
