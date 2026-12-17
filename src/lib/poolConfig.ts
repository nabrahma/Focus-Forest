import type { PoolConfig } from "pg";

// Parameters Prisma's own engine read from the URL; node-postgres doesn't know them.
const PRISMA_ONLY = ["pgbouncer", "connection_limit", "pool_timeout", "connect_timeout", "socket_timeout", "statement_cache_size", "schema", "sslmode", "sslaccept", "sslcert", "sslidentity", "sslpassword"];
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * DATABASE_URL as node-postgres pool settings (Prisma 7 talks to Postgres
 * through the pg driver), keeping how Prisma 5's engine treated the same URL:
 *
 * - TLS: the engine encrypted by default (sslmode=prefer) without checking
 *   the certificate, and Supabase's is signed by Supabase's own CA. pg would
 *   connect in plain text, so remote hosts get TLS here too. Set
 *   DATABASE_CA_CERT (Supabase → Database → SSL, the PEM text) to also verify
 *   the server; sslmode=disable or sslmode=verify-full in the URL still work.
 * - connection_limit and pool_timeout become the pool's size and wait.
 */
export function poolConfig(url: string, caCert = process.env.DATABASE_CA_CERT): PoolConfig {
  const u = new URL(url);
  const p = u.searchParams;
  const limit = Number(p.get("connection_limit"));
  const wait = Number(p.get("pool_timeout"));
  const sslmode = p.get("sslmode");
  for (const k of PRISMA_ONLY) p.delete(k);

  let ssl: PoolConfig["ssl"];
  if (sslmode === "disable" || (!sslmode && LOCAL_HOSTS.has(u.hostname))) ssl = false;
  else if (caCert) ssl = { ca: caCert.replace(/\\n/g, "\n"), rejectUnauthorized: true };
  else if (sslmode === "verify-full" || sslmode === "verify-ca") ssl = { rejectUnauthorized: true };
  else ssl = { rejectUnauthorized: false };

  return {
    connectionString: u.toString(),
    ssl,
    ...(limit > 0 ? { max: limit } : {}),
    connectionTimeoutMillis: wait > 0 ? wait * 1000 : 10_000,
  };
}
