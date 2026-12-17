import cron, { type ScheduledTask } from "node-cron";
import { prisma } from "../lib/prisma";
import { isZone, offsetOf } from "../lib/timezone";
import { upsertStreak, resetStreak, toUtcMidnight } from "../services/streakService";
import { updateSoloLeaderboard, updateGroupsLeaderboard } from "../services/leaderboardService";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** How often the cron fires, in minutes. Also the width of the midnight window. */
export const CRON_INTERVAL_MINUTES = 15;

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
export function isLocalMidnight(
  utcDate: Date,
  utcOffsetMinutes: number,
  windowMinutes: number = CRON_INTERVAL_MINUTES
): boolean {
  const utcMinutesOfDay = utcDate.getUTCHours() * 60 + utcDate.getUTCMinutes();
  // Normalise into [0, 1440) — handles negative offsets and day wrap-around.
  const localMinutesOfDay = (((utcMinutesOfDay + utcOffsetMinutes) % 1440) + 1440) % 1440;
  return localMinutesOfDay < windowMinutes;
}

/**
 * Returns the distinct utc_offset values currently stored on users whose local
 * time is inside the midnight window.
 */
async function getMidnightOffsets(utcDate: Date): Promise<number[]> {
  // daylight saving: bring everyone with a real zone onto today's offset first
  const zones = await prisma.user.groupBy({ by: ["timeZone"], where: { timeZone: { not: null } } });
  for (const z of zones) {
    if (!z.timeZone || !isZone(z.timeZone)) continue;
    const off = offsetOf(z.timeZone, utcDate);
    await prisma.user.updateMany({ where: { timeZone: z.timeZone, NOT: { utcOffset: off } }, data: { utcOffset: off } });
  }
  const distinct = await prisma.user.groupBy({ by: ["utcOffset"] });
  return distinct
    .map((row) => row.utcOffset)
    .filter((offset) => isLocalMidnight(utcDate, offset));
}

/**
 * Get YYYY-MM-DD string for a user's local "yesterday" relative to their
 * local midnight (i.e., the day that just ended).
 *
 * When midnight fires for a user, their local clock just rolled to 00:00 of a
 * new day. The day that ended is "yesterday" in their timezone.
 *
 * We compute: (utcNow + utcOffset) - 1 day, then format as YYYY-MM-DD.
 */
function getLocalYesterday(utcNow: Date, utcOffsetMinutes: number): string {
  const localMsNow = utcNow.getTime() + utcOffsetMinutes * 60 * 1000;
  // Subtract 1 day (we are exactly at midnight local, so -1 day = yesterday)
  const yesterdayMs = localMsNow - 24 * 60 * 60 * 1000;
  const d = new Date(yesterdayMs);
  return d.toISOString().slice(0, 10); // "YYYY-MM-DD"
}

/**
 * Returns the YYYY-MM-DD string for the local "today" (the new day that just started).
 */
function getLocalToday(utcNow: Date, utcOffsetMinutes: number): string {
  const localMsNow = utcNow.getTime() + utcOffsetMinutes * 60 * 1000;
  const d = new Date(localMsNow);
  return d.toISOString().slice(0, 10); // "YYYY-MM-DD"
}

// ---------------------------------------------------------------------------
// Weekly forest completion check
// ---------------------------------------------------------------------------

/**
 * Checks whether the ISO week containing `dateStr` has all 7 days with sessions.
 * ISO week: Monday (day 1) → Sunday (day 7).
 *
 * Called after a tree is finalised — if the completed week is fully filled,
 * we log it here. This is the hook for future archival / notification logic.
 *
 * @param userId  - User to check
 * @param dateStr - YYYY-MM-DD of the day that just ended (yesterday)
 */
async function checkWeeklyForestCompletion(
  userId: string,
  dateStr: string
): Promise<void> {
  const date = new Date(`${dateStr}T00:00:00.000Z`);

  // ISO week: Monday = 1, Sunday = 7
  // JS getUTCDay(): 0=Sun, 1=Mon, ..., 6=Sat → we only check on Sunday (end of ISO week)
  const dayOfWeek = date.getUTCDay(); // 0 = Sunday
  if (dayOfWeek !== 0) return; // Only check at the end of the ISO week (Sunday)

  // Build the Monday of this week
  const mondayMs = date.getTime() - 6 * 24 * 60 * 60 * 1000; // Sunday - 6 days = Monday
  const mondayDate = new Date(mondayMs);
  const sundayDate = date; // = the day that just ended

  // Count how many days in Mon–Sun have total_sessions > 0
  const weekTrees = await prisma.dailyTree.findMany({
    where: {
      userId,
      date: {
        gte: mondayDate,
        lte: sundayDate,
      },
      totalSessions: { gt: 0 },
    },
    select: { date: true },
  });

  if (weekTrees.length === 7) {
    // All 7 days had at least one session — the weekly forest is complete!
    const weekLabel = getISOWeekLabel(mondayDate);
    console.log(
      `[midnightReset] 🌳 Weekly forest COMPLETE for user ${userId} — week ${weekLabel}`
    );
    // TODO: trigger push notification, write to weekly_forests archive table, etc.
  }
}

/**
 * Returns an ISO week label like "2026-W12".
 */
function getISOWeekLabel(monday: Date): string {
  const year = monday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4)); // Jan 4 is always in week 1
  const weekNum =
    Math.ceil(
      ((monday.getTime() - jan4.getTime()) / 86400000 +
        jan4.getUTCDay() +
        1) /
        7
    );
  return `${year}-W${String(weekNum).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Core reset logic
// ---------------------------------------------------------------------------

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
export async function runMidnightReset(
  options: { forceAllUsers?: boolean } = {}
): Promise<void> {
  const utcNow = new Date();

  let users: { id: string; utcOffset: number; createdAt: Date }[];

  if (options.forceAllUsers) {
    // Dev-only escape hatch (POST /dev/midnight-reset) — process everyone
    // regardless of their local clock.
    console.log(`[midnightReset] FORCED run at ${utcNow.toISOString()} — all users.`);
    users = await prisma.user.findMany({ select: { id: true, utcOffset: true, createdAt: true } });
  } else {
    const targetOffsets = await getMidnightOffsets(utcNow);

    console.log(
      `[midnightReset] Running at ${utcNow.toISOString()} — targeting UTC offsets: ${
        targetOffsets.length ? targetOffsets.join(", ") : "none"
      } min`
    );

    if (targetOffsets.length === 0) {
      console.log(`[midnightReset] No users at local midnight this run.`);
      return;
    }

    users = await prisma.user.findMany({
      where: { utcOffset: { in: targetOffsets } },
      select: { id: true, utcOffset: true, createdAt: true },
    });
  }

  if (users.length === 0) {
    console.log(`[midnightReset] No users to process this hour.`);
    return;
  }

  console.log(`[midnightReset] Processing ${users.length} user(s).`);

  // Auto-abandon stale sessions before processing users
  try {
    await autoAbandonStaleSessions();
  } catch (err) {
    console.error(`[midnightReset] Failed to auto-abandon stale sessions:`, err);
  }

  // Process each user sequentially to avoid thundering-herd on the DB.
  // For large user bases this should be batched/parallelised with a job queue.
  for (const user of users) {
    try {
      await processUserMidnight(user.id, user.utcOffset, user.createdAt, utcNow);
    } catch (err) {
      // Log and continue — one user's failure shouldn't block others
      console.error(`[midnightReset] Error processing user ${user.id}:`, err);
    }
  }

  // After all users are processed, recompute group leaderboard in one pass.
  // (Group membership can change any time, so a full recompute is safest.)
  try {
    await updateGroupsLeaderboard();
    console.log(`[midnightReset] Groups leaderboard updated.`);
  } catch (err) {
    console.error(`[midnightReset] Failed to update groups leaderboard:`, err);
  }

  console.log(`[midnightReset] Done.`);
}

/**
 * Auto-abandon sessions that are still active after expectedEndAt + 60 minutes.
 * Called during midnight reset to clean up stale sessions.
 */
async function autoAbandonStaleSessions(): Promise<void> {
  const now = new Date();
  const cutoffTime = new Date(now.getTime() - 60 * 60 * 1000); // 60 minutes ago

  const { count } = await prisma.session.updateMany({
    where: { state: "active", expectedEndAt: { lte: cutoffTime } },
    data: { state: "abandoned", abandonedAt: now },
  });

  console.log(`[midnightReset] Auto-abandoned ${count} stale session(s).`);
}

/** Maximum number of past local days a single run will backfill. */
const MAX_CATCHUP_DAYS = 30;

/** "YYYY-MM-DD" + n days, as a local date string. */
function addDaysToDateStr(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Builds the ascending list of local dates that still need finalising for this
 * user: everything from the later of (signup day, today − MAX_CATCHUP_DAYS) up
 * to and including yesterday.
 *
 * Normally this is a single day. It is a list so that a server restart, a
 * deploy, or an outage spanning the user's midnight window does not leave days
 * permanently unfinalised (which would freeze their streak and leaderboard
 * score).
 */
function buildPendingDays(
  todayStr: string,
  yesterdayStr: string,
  createdAt: Date,
  utcOffset: number
): string[] {
  const signupStr = new Date(createdAt.getTime() + utcOffset * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const oldestAllowed = addDaysToDateStr(todayStr, -MAX_CATCHUP_DAYS);
  let cursor = signupStr > oldestAllowed ? signupStr : oldestAllowed;

  const days: string[] = [];
  while (cursor <= yesterdayStr) {
    days.push(cursor);
    cursor = addDaysToDateStr(cursor, 1);
  }
  return days;
}

async function processUserMidnight(
  userId: string,
  utcOffset: number,
  createdAt: Date,
  utcNow: Date
): Promise<void> {
  const yesterdayStr = getLocalYesterday(utcNow, utcOffset);
  const todayStr = getLocalToday(utcNow, utcOffset);
  const todayDate = toUtcMidnight(todayStr);

  const pendingDays = buildPendingDays(todayStr, yesterdayStr, createdAt, utcOffset);

  // One query for the whole catch-up window instead of one lookup per day.
  const treesByDay = new Map(
    pendingDays.length === 0
      ? []
      : (
          await prisma.dailyTree.findMany({
            where: {
              userId,
              date: { gte: toUtcMidnight(pendingDays[0]), lte: toUtcMidnight(yesterdayStr) },
            },
          })
        ).map((t) => [t.date.toISOString().slice(0, 10), t])
  );

  // ------------------------------------------------------------------
  // Step 1+2: finalise each unfinalised past day, oldest first, and move the
  // streak along with it. Order matters — upsertStreak only increments when the
  // new active date is exactly one day after the last one.
  // ------------------------------------------------------------------
  for (const dayStr of pendingDays) {
    const dayDate = toUtcMidnight(dayStr);

    const existingTree = treesByDay.get(dayStr);

    if (existingTree?.finalisedAt) {
      // Already finalised (double-fire, or an earlier catch-up run) — skip.
      continue;
    }

    // A session started late on this day may still be running (23:50 → 00:15).
    // Finalising now would mark the day bare and zero the streak, and the late
    // completion could only restart it at 1. Leave the day open; the catch-up
    // window finalises it on the next run, once the session has ended.
    if (!existingTree || existingTree.totalSessions === 0) {
      const dayStartUtc = new Date(dayDate.getTime() - utcOffset * 60_000);
      const stillRunning = await prisma.session.count({
        where: {
          userId,
          state: "active",
          createdAt: { gte: dayStartUtc, lt: new Date(dayStartUtc.getTime() + 86_400_000) },
        },
      });
      if (stillRunning > 0) {
        console.log(`[midnightReset] User ${userId}: ${dayStr} has a session in progress — deferring.`);
        break; // later days must wait too, or the streak would be applied out of order
      }
    }

    let hadSessions: boolean;

    if (existingTree) {
      hadSessions = existingTree.totalSessions > 0;

      await prisma.dailyTree.update({
        where: { userId_date: { userId, date: dayDate } },
        data: { isBare: !hadSessions, finalisedAt: utcNow },
      });

      console.log(
        `[midnightReset] User ${userId}: finalised ${dayStr} — stage=${existingTree.stage}, sessions=${existingTree.totalSessions}, isBare=${!hadSessions}`
      );
    } else {
      // No tree row at all — the day was missed entirely (bare soil).
      hadSessions = false;

      await prisma.dailyTree.upsert({
        where: { userId_date: { userId, date: dayDate } },
        update: {},
        create: {
          userId,
          date: dayDate,
          stage: 0,
          glowLevel: 0,
          totalSessions: 0,
          sessionsWithTask: 0,
          isBare: true,
          finalisedAt: utcNow,
        },
      });

      console.log(
        `[midnightReset] User ${userId}: no tree for ${dayStr} — created bare soil record.`
      );
    }

    if (hadSessions) {
      await upsertStreak(userId, dayDate);
      console.log(`[midnightReset] User ${userId}: streak advanced for ${dayStr}.`);
    } else {
      const how = await resetStreak(userId, dayDate);
      console.log(`[midnightReset] User ${userId}: ${how === "rested" ? "rest day used" : "streak reset"} (missed day ${dayStr}).`);
    }
  }

  // ------------------------------------------------------------------
  // Step 3: Update solo leaderboard score
  // ------------------------------------------------------------------
  try {
    await updateSoloLeaderboard(userId);
  } catch (err) {
    // Non-fatal — Redis down should not fail the whole pipeline
    console.error(`[midnightReset] User ${userId}: failed to update solo leaderboard:`, err);
  }

  // ------------------------------------------------------------------
  // Step 4: Seed today's tree (idempotent — skip if a session already created it)
  // ------------------------------------------------------------------
  await prisma.dailyTree.upsert({
    where: { userId_date: { userId, date: todayDate } },
    update: {},
    // finalisedAt stays null — this day is in progress
    create: { userId, date: todayDate },
  });

  // ------------------------------------------------------------------
  // Step 5: Weekly forest completion check
  // ------------------------------------------------------------------
  await checkWeeklyForestCompletion(userId, yesterdayStr);
}

// ---------------------------------------------------------------------------
// Cron schedule
// ---------------------------------------------------------------------------

/**
 * Starts the midnight cron job and returns it (stopped on shutdown).
 *
 * Fires every 15 minutes — half-hour and quarter-hour timezones (IST +330,
 * Nepal +345, Chatham +765) never see local midnight on an hourly tick — and
 * processes the users whose local clock just passed 00:00.
 *
 * Every step is idempotent (finalisedAt guards, upserts), so an overlapping or
 * duplicated run cannot double-count. Still, a run that outlasts the interval
 * is skipped rather than started twice in one process.
 */
let running = false;

export function startMidnightCron(): ScheduledTask {
  const task = cron.schedule(`*/${CRON_INTERVAL_MINUTES} * * * *`, async () => {
    if (running) {
      console.warn("[midnightReset] Previous run still in progress — skipping this tick.");
      return;
    }
    running = true;
    try {
      await runMidnightReset();
    } catch (err) {
      console.error("[midnightReset] Unhandled error in cron:", err);
    } finally {
      running = false;
    }
  });

  console.log(
    `[midnightCron] Midnight reset cron scheduled (fires every ${CRON_INTERVAL_MINUTES} minutes).`
  );
  return task;
}
