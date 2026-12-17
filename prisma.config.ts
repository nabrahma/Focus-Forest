import "dotenv/config";
import { defineConfig } from "prisma/config";

// Prisma CLI settings (migrate, generate, studio). The app itself connects
// through the pg driver adapter in src/lib/prisma.ts, using DATABASE_URL.
//
// Migrations need a direct connection: a pooler (Neon's "-pooler" host) runs
// in transaction mode, which migrate can't use. So the CLI prefers DIRECT_URL
// and falls back to DATABASE_URL when there's no pooler (local Postgres, CI).
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: process.env.DIRECT_URL || process.env.DATABASE_URL,
  },
});
