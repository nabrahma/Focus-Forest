import { prisma } from "../lib/prisma";

/** Tree species a user can plant. Purely cosmetic; validated so junk never lands in the DB. */
export const TREE_SPECIES = ["oak", "pine", "birch", "maple", "palm"] as const;
export type TreeSpecies = (typeof TREE_SPECIES)[number];

// glow_level: 0–4 — PRD 3.5, tasks_completed / total_sessions_today → glow tier
function computeGlowLevel(sessionsWithTask: number, totalSessions: number): number {
  if (totalSessions === 0) return 0;
  return Math.min(4, Math.floor((sessionsWithTask / totalSessions) * 4));
}

// stage: 0–4. Thresholds: 1.0 / 2.0 / 3.0 / 4.0
function computeStage(cumulativeProgress: number): number {
  if (cumulativeProgress >= 4.0) return 4;
  if (cumulativeProgress >= 3.0) return 3;
  if (cumulativeProgress >= 2.0) return 2;
  if (cumulativeProgress >= 1.0) return 1;
  return 0;
}

export interface TreeState {
  /** The user's local calendar day this tree belongs to (UTC-midnight Date). */
  date: Date;
  stage: number;
  glowLevel: number;
  stageProgress: number; // cumulative progress today
  totalSessions: number;
  sessionsWithTask: number;
  species: string | null;
}

/**
 * Returns the UTC-midnight Date key for the local calendar day that `at` falls
 * on for a user at `utcOffsetMinutes`.
 */
export function localDateKey(at: Date, utcOffsetMinutes: number): Date {
  const localMs = at.getTime() + utcOffsetMinutes * 60 * 1000;
  return new Date(new Date(localMs).toISOString().slice(0, 10));
}

/**
 * Upserts the daily_trees row for the local day a session belongs to.
 *
 * Every field is recomputed from the sessions table rather than incremented, so
 * the row is always consistent with the source data and re-running this for the
 * same session cannot double-count.
 *
 * NOTE: the session row is written to the DB *before* this runs (sessions.ts
 * step 4 → 5), so the aggregate below already includes the current session.
 *
 * @param userId      - the owner
 * @param sessionAt   - the session's createdAt; a session belongs to the local
 *                      day it *started*, not the day it was submitted.
 */
export async function upsertDailyTree(
  userId: string,
  sessionAt: Date = new Date(),
  species: string | null = null
): Promise<TreeState> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { utcOffset: true },
  });

  // Date key in daily_trees — "YYYY-MM-DDT00:00:00.000Z"
  const todayDate = localDateKey(sessionAt, user.utcOffset);

  // Real UTC bounds of that local day.
  // Example: IST is +330. Local midnight = 18:30 UTC the previous day.
  const localDayStartUtc = new Date(todayDate.getTime() - user.utcOffset * 60 * 1000);
  const localDayEndUtc = new Date(localDayStartUtc.getTime() + 24 * 60 * 60 * 1000);

  const dayWindow = {
    userId,
    state: "completed" as const,
    createdAt: { gte: localDayStartUtc, lt: localDayEndUtc },
  };

  // Only completed sessions count — active and abandoned ones must not grow the tree.
  const [agg, sessionsWithTask] = await Promise.all([
    prisma.session.aggregate({
      where: dayWindow,
      _sum: { stageProgress: true },
      _count: { _all: true },
    }),
    prisma.session.count({ where: { ...dayWindow, taskStatus: "completed" } }),
  ]);

  const cumulativeProgress = agg._sum.stageProgress ?? 0;
  const totalSessions = agg._count._all;
  const stage = computeStage(cumulativeProgress);
  const glowLevel = computeGlowLevel(sessionsWithTask, totalSessions);

  const updated = await prisma.dailyTree.upsert({
    where: { userId_date: { userId, date: todayDate } },
    create: {
      userId,
      date: todayDate,
      stage,
      glowLevel,
      totalSessions,
      sessionsWithTask,
      isBare: false,
      species,
    },
    update: {
      stage,
      glowLevel,
      totalSessions,
      sessionsWithTask,
      isBare: false,
    },
  });

  // The first session that grows the tree decides its species; later ones
  // can't change it (conditional update, so concurrent completes are safe).
  let treeSpecies = updated.species;
  if (!treeSpecies && species) {
    await prisma.dailyTree.updateMany({ where: { id: updated.id, species: null }, data: { species } });
    treeSpecies = (await prisma.dailyTree.findUnique({ where: { id: updated.id }, select: { species: true } }))?.species ?? species;
  }

  return {
    species: treeSpecies,
    date: todayDate,
    stage: updated.stage,
    glowLevel: updated.glowLevel,
    stageProgress: cumulativeProgress,
    totalSessions: updated.totalSessions,
    sessionsWithTask: updated.sessionsWithTask,
  };
}
