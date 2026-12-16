import { prisma } from "../lib/prisma";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface StreakState {
  currentStreak: number;
  longestStreak: number;
  restDays: number;
}

/** Rest days a keeper can bank, and how many streak days earn one. */
export const MAX_REST_DAYS = 2;
export const DAYS_PER_REST = 7;

/** A streak that reaches each multiple of 7 banks a rest day (up to the max). */
const earned = (before: number, after: number, rest: number) =>
  Math.min(MAX_REST_DAYS, rest + (Math.floor(after / DAYS_PER_REST) - Math.floor(before / DAYS_PER_REST)));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Returns the number of whole days between two UTC-normalised Date objects.
 * Both dates should have their time zeroed out to midnight UTC.
 */
function daysBetween(a: Date, b: Date): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}

/**
 * Parses a "YYYY-MM-DD" string into a UTC midnight Date.
 */
export function toUtcMidnight(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

// ---------------------------------------------------------------------------
// upsertStreak
// ---------------------------------------------------------------------------
/**
 * Upserts the streak row for a user based on a local calendar date on which
 * they had at least one session.
 *
 * Called from:
 *  - sessions route  → after a live session is submitted (activeDate = today)
 *  - midnightReset   → after finalising a non-bare tree  (activeDate = yesterday)
 *
 * @param userId     - The user's ID
 * @param activeDate - The local calendar date that had sessions (UTC-midnight Date)
 *
 * Logic:
 *   - No existing row → create with currentStreak = 1
 *   - lastActiveDate == activeDate → same day, no change (idempotent)
 *   - lastActiveDate == activeDate - 1 day → consecutive, increment
 *   - one missed day and a rest day banked → the rest day bridges it, increment
 *   - otherwise a gap → reset to 1
 */
export async function upsertStreak(
  userId: string,
  activeDate: Date
): Promise<StreakState> {
  const existing = await prisma.streak.findUnique({ where: { userId } });

  if (!existing) {
    // First-ever session for this user — create streak row
    const created = await prisma.streak.create({
      data: {
        userId,
        currentStreak: 1,
        longestStreak: 1,
        lastActiveDate: activeDate,
      },
    });
    return {
      currentStreak: created.currentStreak,
      longestStreak: created.longestStreak,
      restDays: created.restDays,
    };
  }

  const lastDate = new Date(existing.lastActiveDate);
  const diff = daysBetween(lastDate, activeDate);

  let newCurrentStreak: number;
  let restDays = existing.restDays;

  if (diff === 0 && existing.currentStreak > 0) {
    // Same calendar day — already counted, no change needed
    return {
      currentStreak: existing.currentStreak,
      longestStreak: existing.longestStreak,
      restDays,
    };
  } else if (diff === 0) {
    // Same day, but the streak sits at 0. This happens when a row was seeded at
    // signup with lastActiveDate = signup day — without this branch the user's
    // very first day would never count.
    newCurrentStreak = 1;
  } else if (diff === 1) {
    // Consecutive day — increment
    newCurrentStreak = existing.currentStreak + 1;
  } else if (diff === 2 && restDays > 0 && existing.currentStreak > 0) {
    // One missed day that the midnight job hasn't bridged yet: a banked rest
    // day covers it, so the streak carries on.
    restDays -= 1;
    newCurrentStreak = existing.currentStreak + 1;
  } else if (diff < 0) {
    // activeDate is older than lastActiveDate (out-of-order catch-up) — the
    // streak already accounts for a later day, so leave it untouched.
    return {
      currentStreak: existing.currentStreak,
      longestStreak: existing.longestStreak,
      restDays,
    };
  } else {
    // Gap — streak broken, reset to 1
    newCurrentStreak = 1;
  }

  const newLongest = Math.max(existing.longestStreak, newCurrentStreak);
  restDays = earned(newCurrentStreak > existing.currentStreak ? existing.currentStreak : 0, newCurrentStreak, restDays);

  const updated = await prisma.streak.update({
    where: { userId },
    data: {
      currentStreak: newCurrentStreak,
      longestStreak: newLongest,
      lastActiveDate: activeDate,
      restDays,
    },
  });

  return {
    currentStreak: updated.currentStreak,
    longestStreak: updated.longestStreak,
    restDays: updated.restDays,
  };
}

// ---------------------------------------------------------------------------
// resetStreak
// ---------------------------------------------------------------------------
/**
 * A day ended with no sessions. If a rest day is banked, it covers the day:
 * the streak stands (it doesn't grow) and lastActiveDate moves onto the rest
 * day, so tomorrow continues it. With none banked, currentStreak goes to 0.
 * longestStreak is a historical high and is never touched.
 *
 * If no streak row exists yet, this is a no-op (user hasn't started yet).
 */
export async function resetStreak(userId: string, missedDate?: Date): Promise<"rested" | "reset" | "none"> {
  const existing = await prisma.streak.findUnique({ where: { userId } });
  if (!existing || existing.currentStreak === 0) return "none";

  const bridgeable = missedDate ? daysBetween(new Date(existing.lastActiveDate), missedDate) === 1 : false;
  if (bridgeable && existing.restDays > 0) {
    await prisma.streak.update({
      where: { userId },
      data: { restDays: existing.restDays - 1, lastActiveDate: missedDate },
    });
    return "rested";
  }
  await prisma.streak.update({ where: { userId }, data: { currentStreak: 0 } });
  return "reset";
}
