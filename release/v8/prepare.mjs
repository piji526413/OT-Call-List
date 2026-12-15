// Offline package builder. No deploy, project linking, database or network calls.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function validationClient(source, jwt, now = Date.now()) {
  // Input guard only. The Supabase gateway verifies the actual signature.
  if (!/^[\w-]+\.[\w-]+\.[\w-]{43}$/.test(jwt ?? "")) {
    throw Error("Public anon JWT required");
  }
  const decode = (s) => JSON.parse(Buffer.from(s, "base64url").toString());
  const [header, claims] = jwt.split(".").slice(0, 2).map(decode);
  if (
    header.alg !== "HS256" || claims.iss !== "supabase" ||
    claims.role !== "anon" || claims.ref !== "zlwjqgdleetuliyroevp" ||
    !Number.isSafeInteger(claims.exp) || claims.exp <= now / 1000 ||
    Object.keys(claims).some((k) =>
      !["iss", "ref", "role", "iat", "exp"].includes(k)
    )
  ) {
    throw Error("Expected unexpired production public anon key");
  }
  const target = /("\/admin-validate",\s*\{\s*method: "POST",\s*headers: \{)/g;
  if (source.match(target)?.length !== 1) {
    throw Error("Unexpected validation client");
  }
  return source.replace(
    target,
    '$1\n                "Authorization": "Bearer ' + jwt + '",',
  );
}

export function prepare(dir, jwt) {
  const entries = new Map();
  for (
    const manifest of [
      "OTCS_V8_PAGES.sha256",
      "OTCS_V8_BACKEND.sha256",
      "release/v8/additions.sha256",
    ]
  ) {
    for (const line of readFileSync(manifest, "utf8").trim().split("\n")) {
      const [hash, path] = line.split("  ");
      const data = readFileSync(path);
      if (createHash("sha256").update(data).digest("hex") !== hash) {
        throw Error("Drift in " + path);
      }
      if (path === "supabase/config.toml") continue;
      if (path === "release/v8/config.toml") {
        entries.set("supabase/config.toml", data);
      } else if (path.startsWith("supabase/")) entries.set(path, data);
      else if (!path.includes("/")) {
        entries.set(
          "pages/" + path,
          path === "admin-auth.js"
            ? validationClient(data.toString(), jwt)
            : data,
        );
      }
    }
  }
  if (
    !entries.has("supabase/config.toml") || !entries.has("pages/admin-auth.js")
  ) throw Error("Incomplete release");
  mkdirSync(dir, { mode: 0o700 });
  for (const [path, data] of entries) {
    const dest = join(dir, path);
    mkdirSync(resolve(dest, ".."), { recursive: true });
    writeFileSync(dest, data, { flag: "wx", mode: 0o600 });
  }
  // The existing Pages supabase-config.js is preserved separately.
}
if (
  process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url
) {
  prepare(process.argv[2], process.env.OTCS_PUBLIC_ANON_JWT);
}
