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
    var __redis: Redis | null | undefined;
}
export declare const isUpstashConfigured: boolean;
export declare const redis: Redis | null;
//# sourceMappingURL=redis.d.ts.map