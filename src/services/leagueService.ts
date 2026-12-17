import { prisma } from "../lib/prisma";
import { hashStr } from "../shared/island";

/**
 * Weekly leagues: a fair race against about 25 keepers at your level, reset
 * every Monday. Unlike the all-time board (which mostly rewards having been
 * here longest), everyone starts the week at zero.
 *
 *  - Points: stages grown this week. A day's tree tops out at 4, so a week
 *    tops out at 28: an extra hour on Tuesday can't buy the league, showing
 *    up on more days can.
 *  - Your league: set by last week's points, so it moves you up or down a
 *    tier on its own (promotion and relegation without storing anything).
 *  - Your group: keepers in the same league, shuffled by a weekly hash and cut
 *    into groups of 25, so it's a different crowd each week.
 */

export const LEAGUES = ["Seed", "Sprout", "Sapling", "Grove", "Forest", "Heartwood"] as const;
/** Last week's points needed for each league (Seed needs none). */
const FLOORS = [0, 4, 10, 16, 21, 25];
export const GROUP_SIZE = 25;
/** How many places at the top move up a league, and at the bottom move down. */
export const MOVE = 5;

export const leagueOf = (lastWeek: number) => {
  let t = 0;
  for (let k = 0; k < FLOORS.length; k++) if (lastWeek >= FLOORS[k]) t = k;
  return t;
};

/** Monday 00:00 UTC of the ISO week containing `d`. */
export function mondayOf(d: Date) {
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  m.setUTCDate(m.getUTCDate() - ((m.getUTCDay() + 6) % 7));
  return m;
}

export interface LeagueEntry {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  points: number;
  isCurrentUser: boolean;
}

export interface League {
  league: string;
  tier: number;
  weekStart: string;
  endsAt: string;
  promote: number;
  relegate: number;
  entries: LeagueEntry[];
}

async function pointsBetween(from: Date, to: Date) {
  const rows = await prisma.dailyTree.groupBy({
    by: ["userId"],
    where: { date: { gte: from, lt: to }, totalSessions: { gt: 0 } },
    _sum: { stage: true },
  });
  return new Map(rows.map((r) => [r.userId, r._sum.stage ?? 0]));
}

export async function getLeague(userId: string, now = new Date()): Promise<League> {
  const thisMon = mondayOf(now);
  const lastMon = new Date(thisMon.getTime() - 7 * 86400_000);
  const nextMon = new Date(thisMon.getTime() + 7 * 86400_000);
  const [last, cur] = await Promise.all([pointsBetween(lastMon, thisMon), pointsBetween(thisMon, nextMon)]);

  const tier = leagueOf(last.get(userId) ?? 0);
  const week = thisMon.toISOString().slice(0, 10);
  // everyone who focused last week or this week, in my league
  const pool = [...new Set([...last.keys(), ...cur.keys(), userId])].filter((u) => leagueOf(last.get(u) ?? 0) === tier);
  pool.sort((a, b) => hashStr(a + week) - hashStr(b + week) || (a < b ? -1 : 1));
  const at = pool.indexOf(userId);
  const start = Math.floor(at / GROUP_SIZE) * GROUP_SIZE;
  const group = pool.slice(start, start + GROUP_SIZE);

  const users = await prisma.user.findMany({
    where: { id: { in: group } },
    select: { id: true, name: true, avatarUrl: true, isPrivate: true },
  });
  const byId = new Map(users.map((u) => [u.id, u]));
  const entries = group
    .map((id) => ({ id, points: cur.get(id) ?? 0, u: byId.get(id) }))
    .sort((a, b) => b.points - a.points || (a.id < b.id ? -1 : 1))
    .map((e, k) => ({
      rank: k + 1,
      userId: e.id,
      // private keepers race too, without their name
      name: e.id === userId || !e.u?.isPrivate ? e.u?.name ?? "A keeper" : "A private keeper",
      avatarUrl: e.id === userId || !e.u?.isPrivate ? e.u?.avatarUrl ?? null : null,
      points: e.points,
      isCurrentUser: e.id === userId,
    }));

  return {
    league: LEAGUES[tier],
    tier,
    weekStart: week,
    endsAt: nextMon.toISOString(),
    promote: tier < LEAGUES.length - 1 ? MOVE : 0,
    relegate: tier > 0 ? MOVE : 0,
    entries,
  };
}
