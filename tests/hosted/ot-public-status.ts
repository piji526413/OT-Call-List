// Staging only. Never return session IDs, employees, pending actions or tokens.
const base = "https://mssoduthknkzaxizzptm.supabase.co";
const origin = "https://otcs-staging-acceptance.funsquid8192.chatgpt.site";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};
Deno.serve(async (req) => {
  const reply = (status: number, body = {}) =>
    Response.json(body, { status, headers });
  if (req.headers.has("origin") && req.headers.get("origin") !== origin) {
    return reply(403);
  }
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }
  if (req.method !== "POST") return reply(405);
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!key || Deno.env.get("SUPABASE_URL") !== base) return reply(503);
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/New_York",
  }).format(new Date());
  try {
    // Fixed, read-only projection. No caller input is interpolated or forwarded.
    const res = await fetch(
      base +
        "/rest/v1/ot_sessions?select=status&or=(status.eq.in_progress,and(status.eq.completed,session_date.eq." +
        today + "))&limit=2",
      {
        headers: { apikey: key, Authorization: "Bearer " + key },
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) return reply(503);
    const states = (await res.json()).map((row: { status: string }) =>
      row.status
    );
    return reply(200, {
      today,
      completed: states.includes("completed"),
      inProgress: states.includes("in_progress"),
    });
  } catch {
    return reply(503);
  }
});
