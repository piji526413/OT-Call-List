// Emit the owner-private Worker to stdout. Never bundle the production configuration.
import { files } from "./routes.mjs";
import { readFile } from "node:fs/promises";
const assets = {};
for (const file of files) {
  const bytes = await readFile(new URL("../../" + file, import.meta.url));
  let value = bytes.toString();
  if (file === "index.html") {
    value = value.replace(
      "<body>",
      '<body><div style="text-align:center;background:#ffdc73;color:#302400;font-weight:bold;padding:10px">OTCS-STAGING · Synthetic employees only</div>',
    );
  }
  if (file.endsWith(".png")) value = bytes.toString("base64");
  if (
    value.includes("zlwjqgdleetuliyroevp") || value.includes("sb_publishable_")
  ) throw Error(file);
  assets[file] = value;
}
async function handle(req, env) {
  const u = new URL(req.url), file = u.pathname.slice(1) || "index.html";
  function reply(status, body = null, type = "application/json") {
    return new Response(body, {
      status,
      headers: {
        "Content-Type": type,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy":
          "default-src 'self'; connect-src https://mssoduthknkzaxizzptm.supabase.co; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      },
    });
  }
  if (req.method === "GET" && file === "supabase-config.js") {
    // Only the browser-safe staging publishable key may leave the runtime.
    const key = env.OTCS_STAGING_PUBLISHABLE_KEY;
    if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? "")) return reply(503);
    const base = "https://mssoduthknkzaxizzptm.supabase.co";
    return reply(200,
      `const SUPABASE_REST_URL="${base}/rest/v1",SUPABASE_FUNCTIONS_URL="${base}/functions/v1",SUPABASE_PUBLISHABLE_KEY="${key}";`,
      "text/javascript; charset=utf-8",
    );
  }
  if (req.method === "GET" && Object.hasOwn(assets, file)) {
    const png = file.endsWith(".png");
    return reply(
      200,
      png
        ? Uint8Array.from(atob(assets[file]), (c) => c.charCodeAt(0))
        : assets[file],
      png
        ? "image/png"
        : file.endsWith(".css")
        ? "text/css"
        : file.endsWith(".html")
        ? "text/html; charset=utf-8"
        : "text/javascript; charset=utf-8",
    );
  }
  return reply(404);
}
console.log(
  "const assets=" + JSON.stringify(assets) + ";export default {fetch:" + handle.toString() + "};",
);
