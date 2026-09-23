/** How often the cron fires, in minutes. Also the width of the midnight window. */
export declare const CRON_INTERVAL_MINUTES = 15;
/**
 * Returns true when `utcOffsetMinutes` puts the user inside the local-midnight
 * window at `utcDate` — i.e. their local clock reads between 00:00 and 00:14.
 *
 * IMPORTANT: offsets are NOT all whole hours. India is +330, Nepal +345,
 * Newfoundland -210, Chatham +765. An hourly cron that only targets offsets
 * divisible by 60 silently skips every one of those users — their trees are
 * never finalised and their streaks never move. We therefore fire every 15
 * minutes and test each offset against the real local time.
 */
export declare function isLocalMidnight(utcDate: Date, utcOffsetMinutes: number, windowMinutes?: number): boolean;
/**
 * Processes all users whose local time is currently midnight.
 *
 * Pipeline for each user:
 *   1. Finalise yesterday's daily_trees row (lock stage, mark is_bare if needed)
 *   2. Update or reset streak based on whether the tree had sessions
 *   3. Seed a new daily_trees row for today (idempotent upsert)
 *   4. Check if the just-completed ISO week is a full forest
 *
 * Exported separately from the cron schedule so it can be called directly
 * in tests or via the dev trigger route without waiting for :00.
 */
export declare function runMidnightReset(options?: {
    forceAllUsers?: boolean;
}): Promise<void>;
/**
 * Starts the midnight cron job.
 * Fires at the top of every hour ("0 * * * *") — processes users in the batch
 * whose local time is currently 00:00.
 *
 * Called once during server startup from src/index.ts.
 */
export declare function startMidnightCron(): void;
//# sourceMappingURL=midnightReset.d.ts.map