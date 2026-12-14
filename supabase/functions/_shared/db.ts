// deno-lint-ignore no-import-prefix -- Pin the same driver in standalone Edge bundles and isolated tests.
import postgres from "npm:postgres@3.4.7";

export function verifiedHost(host: string) {
  // postgres.js omits SNI for IP literals. Require a single DNS host.
  if (
    host.length > 253 || !/^[a-z]/i.test(host.split(".").at(-1) || "") ||
    !host.split(".").every((label) =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)
    )
  ) {
    throw Error("Expected database DNS hostname");
  }
  return host;
}
export function connect() {
  const env = (key: string) => {
    const value = Deno.env.get("OT_AUTH_DB_" + key);
    if (!value) throw Error("Configuration missing");
    return value;
  };
  return postgres({
    host: verifiedHost(env("HOST")),
    port: Number(Deno.env.get("OT_AUTH_DB_PORT") || 5432),
    username: env("USER"),
    password: env("PASSWORD"),
    database: env("NAME"),
    ssl: {
      rejectUnauthorized: true,
      servername: verifiedHost(env("HOST")),
      ca: Deno.env.get("OT_AUTH_DB_CA"),
    },
    prepare: false,
    max: 1,
    connect_timeout: 10,
  });
}
