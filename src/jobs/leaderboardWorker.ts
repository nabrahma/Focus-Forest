import { Worker } from "bullmq";
import { redisConnection } from "../lib/queue";
import { updateSoloLeaderboard } from "../services/leaderboardService";

// Only spin up a worker when Redis is actually configured — otherwise BullMQ
// would sit in a permanent reconnect loop against localhost.
export const leaderboardWorker = redisConnection
  ? new Worker(
      "leaderboard-sync",
      async (job) => {
        const { userId } = job.data;
        if (!userId) throw new Error("Missing userId in payload");
        console.log(`[Worker] Running leaderboard sync for user ${userId}`);
        await updateSoloLeaderboard(userId);
      },
      {
        connection: redisConnection,
        concurrency: 5,
      }
    )
  : null;

leaderboardWorker?.on("completed", (job) => {
  console.log(`[Worker] Successfully synced leaderboard for Job ID: ${job.id}`);
});

leaderboardWorker?.on("failed", (job, err) => {
  console.error(`[Worker] Job ${job?.id} failed with error:`, err);
});

// Connection-level errors are already reported once by lib/queue.ts. Without a
// listener here BullMQ's duplicated connections dump a full stack trace per
// retry, which buries real startup output.
let _workerErrLogged = false;
leaderboardWorker?.on("error", (err) => {
  if (!_workerErrLogged) {
    _workerErrLogged = true;
    console.warn(`[Worker] Leaderboard worker offline: ${err.message}`);
  }
});
