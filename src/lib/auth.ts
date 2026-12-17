import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { bearer } from "better-auth/plugins";
import { prisma } from "./prisma";

/**
 * Sign-in, run inside this API with Better Auth (open source) and stored in
 * our own Postgres: users, password hashes (scrypt) and sessions. Nothing goes
 * to a third-party auth service.
 *
 * The client never calls Better Auth's own HTTP routes: src/routes/auth.ts keeps
 * the API's /auth/signup, /login, /logout and /refresh and calls `auth.api.*`
 * on the server. Sessions are rows in auth_sessions, so logging out (or
 * deleting the account) ends them at once.
 */
const secret = process.env.BETTER_AUTH_SECRET;
if (!secret && process.env.NODE_ENV === "production") {
  throw new Error("BETTER_AUTH_SECRET is not set. Make one with: openssl rand -base64 32");
}

export const SESSION_DAYS = 30;

export const auth = betterAuth({
  // Signs the session cookie. A fixed throwaway value only outside production.
  secret: secret || "focusforest-local-development-secret-not-for-production",
  baseURL: process.env.BETTER_AUTH_URL || process.env.APP_URL?.split(",")[0]?.trim() || "http://localhost:3000",
  basePath: "/api/v1/auth",
  trustedOrigins: (process.env.APP_URL ?? "").split(",").map((o) => o.trim()).filter(Boolean),
  // transaction: a signup writes the user and its password row together or
  // not at all, so a failed or raced signup can't leave a half-made account.
  database: prismaAdapter(prisma, { provider: "postgresql", transaction: true }),
  user: {
    modelName: "user",
    fields: { image: "avatarUrl" },
    // Set at signup in the same insert, so a new user is never briefly public
    // or on the wrong day. Only our server calls signUpEmail; Better Auth's
    // own HTTP routes are not mounted.
    additionalFields: {
      utcOffset: { type: "number", required: false, defaultValue: 0 },
      timeZone: { type: "string", required: false },
      isPrivate: { type: "boolean", required: false, defaultValue: true },
    },
  },
  session: {
    modelName: "authSession",
    expiresIn: SESSION_DAYS * 24 * 60 * 60,
    // A session in use is extended at most once a day.
    updateAge: 24 * 60 * 60,
  },
  account: { modelName: "authAccount" },
  verification: { modelName: "authVerification" },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  // Our routes already rate-limit signup and login (express-rate-limit).
  rateLimit: { enabled: false },
  advanced: {
    // Same ids as every other table: UUIDs.
    database: { generateId: "uuid" },
    cookiePrefix: "ff",
    useSecureCookies: process.env.NODE_ENV === "production",
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
  },
  telemetry: { enabled: false },
  // "info" would log the address of every signup attempt for an existing email.
  logger: { level: "warn" },
  // Authorization: Bearer <session token> works too (scripts, tests).
  plugins: [bearer()],
});
