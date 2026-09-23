import { Queue } from "bullmq";
import Redis from "ioredis";

/**
 * Redis is optional infrastructure. Without REDIS_URL the app still runs —
 * BullMQ queues and the token blocklist degrade to no-ops rather than pointing
 * ioredis at localhost:6379 and retrying forever.
 */
export const isRedisConfigured = Boolean(process.env.REDIS_URL);

/** Give up reconnecting after this many attempts (~1 minute of backoff). */
const MAX_REDIS_RETRIES = 8;

export const redisConnection = isRedisConfigured
  ? new Redis(process.env.REDIS_URL as string, {
      maxRetriesPerRequest: null,
      // Prevents the terminal being flooded with connection errors when Redis
      // is unreachable from the local network (e.g., behind a firewall).
      lazyConnect: true,
      connectTimeout: 5000,
      retryStrategy: (times: number) => {
        // Back off 1s, 2s, 4s ... then stop. An unreachable or placeholder
        // REDIS_URL otherwise reconnects forever and floods the logs.
        if (times > MAX_REDIS_RETRIES) return null;
        return Math.min(2 ** (times - 1) * 1000, 30000);
      },
      reconnectOnError: () => false,
    })
  : null;

let _redisErrLogged = false;
redisConnection?.on("error", (err: any) => {
  if (!_redisErrLogged) {
    _redisErrLogged = true;
    console.warn(
      `⚠️  Redis unavailable (${err.code ?? err.message}) — BullMQ queues and the ` +
        `token blocklist are disabled. The API is otherwise unaffected.`
    );
  }
});

if (!isRedisConfigured) {
  console.warn("⚠️  REDIS_URL not set — background queues disabled.");
}

export const leaderboardQueue = redisConnection
  ? new Queue("leaderboard-sync", { connection: redisConnection })
  : null;
