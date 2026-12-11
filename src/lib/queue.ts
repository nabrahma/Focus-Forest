import { Queue } from "bullmq";
import Redis from "ioredis";

/**
 * Redis is optional infrastructure. Without REDIS_URL the app still runs —
 * BullMQ queues and the token blocklist degrade to no-ops rather than pointing
 * ioredis at localhost:6379 and retrying forever.
 */
export const isRedisConfigured = Boolean(process.env.REDIS_URL);

/**
 * Reconnect forever with capped backoff (1s, 2s, 4s … 30s). Giving up after a
 * few attempts — as this used to — left the connection closed for good after
 * any outage longer than a minute: logout revocation and the queue stayed dead
 * until the next restart. Callers on the request path must check
 * `isRedisReady()` first (see tokenBlocklist), because BullMQ requires
 * maxRetriesPerRequest: null, which makes commands wait while disconnected.
 */
export const redisConnection = isRedisConfigured
  ? new Redis(process.env.REDIS_URL as string, {
      maxRetriesPerRequest: null,
      connectTimeout: 5000,
      retryStrategy: (times: number) => Math.min(2 ** (times - 1) * 1000, 30_000),
    })
  : null;

/** True while Redis is connected and accepting commands. */
export function isRedisReady(): boolean {
  return redisConnection?.status === "ready";
}

// Log an outage once, and its recovery once — not every retry.
let redisDown = false;
redisConnection?.on("error", (err: NodeJS.ErrnoException) => {
  if (!redisDown) {
    redisDown = true;
    console.warn(
      `⚠️  Redis unavailable (${err.code ?? err.message}) — queues and the token ` +
        `blocklist are paused; retrying in the background. The API is otherwise unaffected.`
    );
  }
});
redisConnection?.on("ready", () => {
  if (redisDown) console.log("✅ Redis reconnected.");
  redisDown = false;
});

if (!isRedisConfigured) {
  console.warn("⚠️  REDIS_URL not set — background queues disabled.");
}

export const leaderboardQueue = redisConnection
  ? new Queue("leaderboard-sync", { connection: redisConnection })
  : null;
