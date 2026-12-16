import { prisma } from "../lib/prisma";

export interface SummaryStats {
  totalMinutes: number;
  treesCompleted: number;
  sessions: number;
  taskCompletionRate: number;
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  /** Rest days banked: a missed day spends one instead of breaking the streak. */
  restDays: number;
}

export async function getSummaryStats(userId: string): Promise<SummaryStats> {
  // Query total minutes using aggregate sum
  const minutesAgg = await prisma.session.aggregate({
    where: { userId, state: 'completed' },
    _sum: { focusMinutes: true }
  });

  // Query trees completed (stage = 4)
  const treesCount = await prisma.dailyTree.count({
    where: { userId, stage: 4 }
  });

  // Query total completed sessions
  const sessionsCount = await prisma.session.count({
    where: { userId, state: 'completed' }
  });

  // Query completed tasks (completed sessions with taskStatus = 'completed')
  const tasksCompletedCount = await prisma.session.count({
    where: { userId, state: 'completed', taskStatus: 'completed' }
  });

  // Calculate task completion rate (return 0 if no sessions)
  const taskCompletionRate = sessionsCount > 0 
    ? tasksCompletedCount / sessionsCount 
    : 0;

  return {
    totalMinutes: minutesAgg._sum.focusMinutes ?? 0,
    treesCompleted: treesCount,
    sessions: sessionsCount,
    taskCompletionRate
  };
}

export async function getStreakStats(userId: string): Promise<StreakStats> {
  // Query streak record using findUnique
  const streak = await prisma.streak.findUnique({
    where: { userId },
    select: {
      currentStreak: true,
      longestStreak: true,
      lastActiveDate: true,
      restDays: true
    }
  });

  // If no streak record exists, return default values
  if (!streak) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      lastActiveDate: null,
      restDays: 1
    };
  }

  // Format lastActiveDate as YYYY-MM-DD string
  const formattedDate = streak.lastActiveDate.toISOString().split('T')[0];

  return {
    currentStreak: streak.currentStreak,
    longestStreak: streak.longestStreak,
    lastActiveDate: formattedDate,
    restDays: streak.restDays
  };
}

// ---------------------------------------------------------------------------
// Weekly summary — PRD 3.12: sessions done, focus minutes, tasks completed and
// task completion rate for the user's current local week (Monday → Sunday).
// ---------------------------------------------------------------------------
export interface WeekStats {
  weekId: string; // ISO week, e.g. "2026-W39"
  weekStart: string; // local Monday, "YYYY-MM-DD"
  weekEnd: string; // local Sunday, "YYYY-MM-DD"
  sessions: number;
  focusMinutes: number;
  tasksSet: number;
  tasksCompleted: number;
  taskCompletionRate: number; // 0.0–1.0, same definition as the summary
  daysActive: number;
}

/** ISO-8601 week label for a UTC-midnight date. */
export function isoWeekId(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum); // Thursday decides the year
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export async function getWeekStats(userId: string): Promise<WeekStats> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { utcOffset: true },
  });
  const offsetMs = user.utcOffset * 60 * 1000;

  // Local "today" as a UTC-midnight key, then back up to Monday.
  const today = new Date(new Date(Date.now() + offsetMs).toISOString().slice(0, 10));
  const monday = new Date(today);
  monday.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  // Real UTC bounds of that local week.
  const windowStart = new Date(monday.getTime() - offsetMs);
  const windowEnd = new Date(windowStart.getTime() + 7 * 86400000);
  const where = {
    userId,
    state: "completed" as const,
    createdAt: { gte: windowStart, lt: windowEnd },
  };

  const [agg, tasksSet, tasksCompleted, daysActive] = await Promise.all([
    prisma.session.aggregate({ where, _count: { _all: true }, _sum: { focusMinutes: true } }),
    prisma.session.count({ where: { ...where, taskText: { not: null } } }),
    prisma.session.count({ where: { ...where, taskStatus: "completed" } }),
    prisma.dailyTree.count({
      where: { userId, date: { gte: monday, lte: sunday }, totalSessions: { gt: 0 } },
    }),
  ]);

  const sessions = agg._count._all;

  return {
    weekId: isoWeekId(monday),
    weekStart: monday.toISOString().slice(0, 10),
    weekEnd: sunday.toISOString().slice(0, 10),
    sessions,
    focusMinutes: agg._sum.focusMinutes ?? 0,
    tasksSet,
    tasksCompleted,
    taskCompletionRate: sessions > 0 ? tasksCompleted / sessions : 0,
    daysActive,
  };
}
