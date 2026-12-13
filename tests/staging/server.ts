// deno-lint-ignore no-import-prefix -- Same pinned client as the handlers
import postgres from "npm:postgres@3.4.7";
import { handler } from "../../supabase/functions/_shared/ot.ts";
const open = () =>
  postgres({
    host: "127.0.0.1",
    database: "postgres",
    username: "ot_auth_backend",
    prepare: false,
    max: 1,
  });
const routes = new Map(
  ["assignment", "holiday"].map((name) =>
    ["/ot-" + name, handler(name as "assignment" | "holiday", open)] as const
  ),
);
Deno.serve(
  { hostname: "127.0.0.1", port: 8001 },
  (req) =>
    routes.get(new URL(req.url).pathname)?.(req) ??
      new Response(null, { status: 404 }),
);
