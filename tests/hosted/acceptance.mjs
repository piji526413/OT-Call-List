// Emit the owner-private Worker to stdout. Never bundle the production configuration.
import { actions, files, tables } from "./routes.mjs";
import { readFile } from "node:fs/promises";
const assets = {};
for (const file of files) {
  const bytes = await readFile(new URL("../../" + file, import.meta.url));
  let value = bytes.toString();
  if (file.endsWith(".js")) {
    value = value.replaceAll('"Authorization"', '"X-OTCS-Session"');
  }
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
assets["supabase-config.js"] =
  'const SUPABASE_REST_URL="/rest/v1",SUPABASE_FUNCTIONS_URL="/functions/v1",SUPABASE_PUBLISHABLE_KEY="preview";';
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
          "default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      },
    });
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
  const [api, v, name, ...rest] = file.split("/");
  if (v !== "v1" || rest.length) return reply(404);
  const write = req.method === "POST" && api === "functions" &&
    actions.includes(name) && !u.search;
  const read = req.method === "GET" && api === "rest" && tables.includes(name);
  if (!write && !read) return reply(405);
  if (
    write &&
    (req.headers.get("origin") !== u.origin ||
      !req.headers.get("content-type")?.startsWith("application/json"))
  ) return reply(403);
  const headers = {
    apikey: env.OTCS_STAGING_PUBLISHABLE_KEY,
    "Content-Type": "application/json",
  };
  const token = req.headers.get("x-otcs-session");
  if (write && token) {
    if (!/^Bearer [a-f0-9]{64}$/.test(token)) return reply(400);
    headers.Authorization = token;
  }
  const body = write ? await req.arrayBuffer() : undefined;
  if (body?.byteLength > 131072) return reply(413);
  try {
    const res = await fetch(
      "https://mssoduthknkzaxizzptm.supabase.co" + u.pathname + u.search,
      { method: req.method, headers, body, redirect: "error" },
    );
    return reply(res.status, res.body);
  } catch {
    return reply(502);
  }
}
console.log(
  "const assets=" + JSON.stringify(assets) + ",actions=" +
    JSON.stringify([...actions]) + ",tables=" + JSON.stringify([...tables]) +
    ";export default {fetch:" + handle.toString() + "};",
);
