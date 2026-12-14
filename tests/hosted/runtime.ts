// Staging only. PostgreSQL bootstrap credentials are injected by the Edge runtime.
// deno-lint-ignore no-import-prefix -- Match the development driver.
import postgres from "npm:postgres@3.4.7";
import { handler } from "../../supabase/functions/_shared/ot.ts";

const ref = "mssoduthknkzaxizzptm";
export function open() {
  const url = Deno.env.get("SUPABASE_DB_URL");
  if (
    !url ||
    Deno.env.get("SUPABASE_URL") !== "https://" + ref + ".supabase.co" ||
    !(new URL(url).hostname === "db." + ref + ".supabase.co" ||
      (new URL(url).hostname.endsWith(".pooler.supabase.com") &&
        new URL(url).username === "postgres." + ref))
  ) throw Error("Wrong environment");
  const db = postgres(url, {
    max: 1,
    prepare: false,
    connect_timeout: 8,
    ssl: { rejectUnauthorized: true },
  });
  // Handlers only issue a single parameterized query per operation.
  const scoped = (
    parts: TemplateStringsArray,
    ...args: postgres.SerializableParameter<never>[]
  ) =>
    db.begin(async (sql) => {
      await sql`set local role ot_auth_backend`;
      return await sql(parts, ...args);
    });
  return Object.assign(scoped, {
    begin: (run: (tx: postgres.TransactionSql) => Promise<unknown>) =>
      db.begin(async (tx) => {
        await tx`set local role ot_auth_backend`;
        return await run(tx);
      }),
    json: db.json,
    end: db.end,
  }) as unknown as typeof db;
}
type Endpoint = Parameters<typeof handler>[0];
export function serveOT(name: Endpoint) {
  Deno.serve(handler(name, open));
}
