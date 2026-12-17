import { Prisma, PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { poolConfig } from "./poolConfig";

/** True when `err` is a unique-constraint violation (two racing inserts). */
export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

function createClient(): PrismaClient {
  // Without DATABASE_URL, queries fail when first run (as with Prisma 5), not at
  // import: modules that only import the client still load, e.g. in unit tests.
  const url = process.env.DATABASE_URL;
  let warned = false;
  const adapter = new PrismaPg(url ? poolConfig(url) : {}, {
    // An idle connection dropped by the server: the pool replaces it. Say so once.
    onPoolError: (err) => {
      if (!warned) console.warn(`⚠️  Database connection dropped (${err.message}); reconnecting.`);
      warned = true;
    },
  });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

// Singleton pattern: reuse the same Prisma Client instance in development
// to avoid exhausting DB connections during hot-reload with node --watch.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
