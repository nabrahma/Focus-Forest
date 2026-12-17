import { Prisma, PrismaClient } from "@prisma/client";

/** True when `err` is a unique-constraint violation (two racing inserts). */
export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

// Singleton pattern: reuse the same Prisma Client instance in development
// to avoid exhausting DB connections during hot-reload with node --watch.
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
