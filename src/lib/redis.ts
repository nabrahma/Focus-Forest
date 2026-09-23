import { Redis } from "@upstash/redis";

/**
 * Upstash Redis client singleton (REST-based — no persistent TCP connection).
 *
 * Optional: when UPSTASH_REDIS_REST_URL / _TOKEN are absent this exports null
 * and callers fall back to PostgreSQL. Constructing the client with undefined
 * credentials only warns, then fails on every command at request time — which
 * previously surfaced as a 500 on the leaderboard page.
 */

declare global {
  // eslint-disable-next-line no-var
  var __redis: Redis | null | undefined;
}

export const isUpstashConfigured = Boolean(
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
);

export const redis: Redis | null =
  global.__redis ??
  (global.__redis = isUpstashConfigured
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL as string,
        token: process.env.UPSTASH_REDIS_REST_TOKEN as string,
      })
    : null);
