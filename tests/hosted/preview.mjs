// Run with Node 20+. Loopback only. No configurable upstream or filesystem root.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { request } from "node:https";
const host = "127.0.0.1:4173";
const target = "mssoduthknkzaxizzptm.supabase.co";
const key = process.env.OTCS_STAGING_PUBLISHABLE_KEY;
if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key || "")) {
  throw Error(
    "Set OTCS_STAGING_PUBLISHABLE_KEY to the staging publishable key.",
  );
}
const files = new Set([
  "index.html",
  "admin-login.css",
  "ot.css",
  "mta-logo.png",
  "employee-data.js",
  "admin-auth.js",
  "employee-admin.js",
  "new-job-pick.js",
  "ot-hours-adjust.js",
  "admin-change-pin.js",
  "ot-call.js",
  "ot-ui.js",
  "boards.js",
]);
const actions = new Set([
  "admin-login",
  "admin-logout",
  "admin-validate",
  "admin-change-pin",
  "employee-add",
  "employee-edit",
  "employee-remove",
  "ot-new-job-pick",
  "ot-hours-adjust",
  "ot-adjustment-history",
  "ot-call-start",
  "ot-call-action",
  "ot-call-status",
  "ot-call-cancel",
  "ot-call-complete",
  "ot-holiday",
  "ot-assignment",
]);
const tables = new Set([
  "employees",
  "ot_sessions",
  "holiday_catalog",
  "holiday_ot",
  "ot_assignment",
]);
createServer(async (req, res) => {
  const finish = (code, data = "", type = "text/plain") => {
    if (res.writableEnded) return;
    res.writeHead(code, {
      "Content-Type": type + "; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    });
    res.end(data);
  };
  try {
    const origin = "http://" + host;
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== origin) ||
      (req.headers["sec-fetch-site"] &&
        !["same-origin", "none"].includes(req.headers["sec-fetch-site"]))
    )
      return finish(403);
    const url = new URL(req.url, origin);
    if (url.origin !== origin) return finish(403);
    const file = url.pathname.slice(1) || "index.html";
    if (req.method === "GET" && file === "supabase-config.js")
      return finish(
        200,
        'const SUPABASE_REST_URL="/rest/v1",SUPABASE_FUNCTIONS_URL="/functions/v1",SUPABASE_PUBLISHABLE_KEY="local-preview";',
        "text/javascript",
      );
    if (req.method === "GET" && files.has(file)) {
      const data = await readFile(new URL("../../" + file, import.meta.url));
      if (file === "index.html")
        return finish(
          200,
          data
            .toString()
            .replace(
              "<body>",
              '<body><div style="padding:10px;text-align:center;background:#ffdc73;color:#302400;font-weight:bold">OTCS-STAGING · Synthetic employees only</div>',
            ),
          "text/html",
        );
      return finish(
        200,
        data,
        file.endsWith(".css")
          ? "text/css"
          : file.endsWith(".png")
            ? "image/png"
            : "text/javascript",
      );
    }
    const api = file.split("/");
    if (api.length !== 3 || api[1] !== "v1") return finish(404);
    const write =
      req.method === "POST" &&
      api[0] === "functions" &&
      actions.has(api[2]) &&
      !url.search;
    const read =
      req.method === "GET" && api[0] === "rest" && tables.has(api[2]);
    if (!write && !read) return finish(405);
    if (
      write &&
      (req.headers.origin !== origin ||
        !req.headers["content-type"]?.startsWith("application/json"))
    )
      return finish(403);
    const headers = { apikey: key, "Content-Type": "application/json" };
    const auth = req.headers.authorization;
    if (write && auth) {
      if (!/^Bearer [a-f0-9]{64}$/.test(auth)) return finish(400);
      headers.Authorization = auth;
    }
    const chunks = [];
    let bytes = 0;
    for await (const chunk of req) {
      bytes += chunk.length;
      if (bytes > 131072) return finish(413);
      chunks.push(chunk);
    }
    const upstream = request(
      {
        hostname: target,
        path: url.pathname + url.search,
        method: req.method,
        headers,
        rejectUnauthorized: true,
        timeout: 15000,
      },
      (reply) => {
        const parts = [];
        reply.on("data", (part) => parts.push(part));
        reply.on("end", () =>
          finish(reply.statusCode, Buffer.concat(parts), "application/json"),
        );
        reply.on("error", () => finish(502));
      },
    );
    upstream.on("timeout", () => upstream.destroy());
    upstream.on("error", () =>
      finish(
        502,
        '{"error":"Staging unavailable. Check network access and TLS."}',
        "application/json",
      ),
    );
    upstream.end(Buffer.concat(chunks));
  } catch {
    finish(400);
  }
}).listen(4173, "127.0.0.1", () =>
  console.log("Synthetic staging preview at http://" + host),
);
