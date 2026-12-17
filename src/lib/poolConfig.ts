import type { PoolConfig } from "pg";

// URL parameters node-postgres doesn't read itself: Prisma 5's engine options,
// and the libpq ones handled below.
const HANDLED_HERE = ["pgbouncer", "connection_limit", "pool_timeout", "connect_timeout", "socket_timeout", "statement_cache_size", "schema", "sslmode", "sslaccept", "sslcert", "sslidentity", "sslpassword", "channel_binding"];
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * DATABASE_URL as node-postgres pool settings (Prisma 7 talks to Postgres
 * through the pg driver).
 *
 * - TLS: on for every remote host, and the server's certificate is checked
 *   (Neon's is publicly trusted). For a host whose certificate comes from its
 *   own CA, set DATABASE_CA_CERT (the PEM text) to check against that CA, or
 *   add sslmode=no-verify to encrypt without checking. sslmode=disable turns
 *   TLS off; local hosts have it off unless the URL asks.
 * - channel_binding=require (in Neon's URLs) binds the password exchange to
 *   that TLS connection, so a man in the middle can't relay it.
 * - connection_limit and pool_timeout become the pool's size and wait.
 */
export function poolConfig(url: string, caCert = process.env.DATABASE_CA_CERT): PoolConfig {
  const u = new URL(url);
  const p = u.searchParams;
  const limit = Number(p.get("connection_limit"));
  const wait = Number(p.get("pool_timeout"));
  const sslmode = p.get("sslmode");
  const channelBinding = p.get("channel_binding") === "require";
  for (const k of HANDLED_HERE) p.delete(k);

  let ssl: PoolConfig["ssl"];
  if (sslmode === "disable" || (!sslmode && LOCAL_HOSTS.has(u.hostname))) ssl = false;
  else if (caCert) ssl = { ca: caCert.replace(/\\n/g, "\n"), rejectUnauthorized: true };
  else if (sslmode === "no-verify") ssl = { rejectUnauthorized: false };
  else ssl = { rejectUnauthorized: true };

  return {
    connectionString: u.toString(),
    ssl,
    ...(channelBinding ? { enableChannelBinding: true } : {}),
    ...(limit > 0 ? { max: limit } : {}),
    connectionTimeoutMillis: wait > 0 ? wait * 1000 : 10_000,
  };
}
