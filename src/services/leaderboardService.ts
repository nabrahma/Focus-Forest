import { Prisma } from "@prisma/client";
import { redis } from "../lib/redis";
import { prisma } from "../lib/prisma";

// ---------------------------------------------------------------------------
// Redis key constants
// ---------------------------------------------------------------------------
const SOLO_KEY = "leaderboard:solo";
const GROUPS_KEY = "leaderboard:groups";

// ---------------------------------------------------------------------------
// Reads are served from PostgreSQL, which is the source of truth.
//
// Redis sorted sets are still written through (PRD 5.2 / 5.3) and remain the
// intended cache, but they are only refreshed by the midnight job — serving
// reads from them meant a tree completed today did not appear until tomorrow,
// and an unconfigured Upstash instance made the leaderboard 500 outright.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// updateSoloLeaderboard
// Recomputes a single user's all-time completed tree count (stage=4) and
// writes it to the leaderboard:solo sorted set via ZADD.
//
// Privacy handling: if the user has isPrivate=true they are removed from the
// sorted set instead.
// ---------------------------------------------------------------------------
export async function updateSoloLeaderboard(userId: string): Promise<void> {
  if (!redis) return;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isPrivate: true },
  });

  if (!user) {
    throw new Error(`User ${userId} not found`);
  }

  if (user.isPrivate) {
    await redis.zrem(SOLO_KEY, userId);
    return;
  }

  const count = await prisma.dailyTree.count({
    where: { userId, stage: 4 },
  });

  await redis.zadd(SOLO_KEY, { score: count, member: userId });
}

// ---------------------------------------------------------------------------
// updateGroupsLeaderboard
// Recomputes all group forest sizes and rewrites them in one pass.
// ---------------------------------------------------------------------------
export async function updateGroupsLeaderboard(): Promise<void> {
  const client = redis;
  if (!client) return;

  const rows = await getGroupRanking();
  if (rows.length === 0) return;

  await Promise.all(
    rows.map((row) =>
      client.zadd(GROUPS_KEY, { score: row.totalTrees, member: row.groupId })
    )
  );
}

// ---------------------------------------------------------------------------
// Ranking helpers (PostgreSQL)
// ---------------------------------------------------------------------------

/**
 * Completed-tree counts (stage 4) keyed by userId. Users with zero completed
 * trees are absent from the map.
 */
async function getCompletedTreeCounts(userIds?: string[]): Promise<Map<string, number>> {
  const grouped = await prisma.dailyTree.groupBy({
    by: ["userId"],
    where: {
      stage: 4,
      ...(userIds ? { userId: { in: userIds } } : {}),
    },
    _count: { _all: true },
  });

  return new Map(grouped.map((g) => [g.userId, g._count._all]));
}

// ---------------------------------------------------------------------------
// getSoloLeaderboard
// Ranked list of public users by all-time completed trees.
// ---------------------------------------------------------------------------
export type SoloLeaderboardEntry = {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  totalTrees: number;
  currentStreak: number;
  isCurrentUser: boolean;
};

export type LeaderboardScope = "global" | "friends" | "none";

/**
 * PRD 3.11 "Friends" = everyone who shares at least one group with the
 * requester, plus the requester themselves.
 */
async function getFriendIds(userId: string): Promise<string[]> {
  const memberships = await prisma.groupMember.findMany({
    where: { group: { members: { some: { userId } } } },
    select: { userId: true },
  });
  return [...new Set([userId, ...memberships.map((m) => m.userId)])];
}

export async function getSoloLeaderboard(
  page: number,
  limit: number,
  scope: LeaderboardScope,
  requesterId: string
): Promise<{ entries: SoloLeaderboardEntry[]; total: number }> {
  if (scope === "none") {
    return { entries: [], total: 0 };
  }

  // Private users opted out of rankings — except that you always see yourself
  // among your friends.
  const friendIds = scope === "friends" ? await getFriendIds(requesterId) : [];
  const where: Prisma.UserWhereInput =
    scope === "friends"
      ? { id: { in: friendIds }, OR: [{ isPrivate: false }, { id: requesterId }] }
      : { isPrivate: false };
  const filter =
    scope === "friends"
      ? Prisma.sql`u.id IN (${Prisma.join(friendIds)}) AND (u.is_private = false OR u.id = ${requesterId})`
      : Prisma.sql`u.is_private = false`;

  const offset = (page - 1) * limit;

  // Ranked and paged in the database: only one page of rows leaves Postgres,
  // instead of every public user on every request. Ties break on streak, then
  // name, then id, so pagination is stable.
  const [rows, total] = await Promise.all([
    prisma.$queryRaw<Omit<SoloLeaderboardEntry, "rank" | "isCurrentUser">[]>`
      SELECT u.id AS "userId",
             u.name,
             u.avatar_url AS "avatarUrl",
             (SELECT COUNT(*) FROM daily_trees t WHERE t.user_id = u.id AND t.stage = 4)::int AS "totalTrees",
             COALESCE(s.current_streak, 0)::int AS "currentStreak"
      FROM users u
      LEFT JOIN streaks s ON s.user_id = u.id
      WHERE ${filter}
      ORDER BY "totalTrees" DESC, "currentStreak" DESC, u.name ASC, u.id ASC
      LIMIT ${limit} OFFSET ${offset}`,
    prisma.user.count({ where }),
  ]);

  const entries = rows.map((row, idx) => ({
    rank: offset + idx + 1,
    ...row,
    isCurrentUser: row.userId === requesterId,
  }));

  return { entries, total };
}

// ---------------------------------------------------------------------------
// getGroupsLeaderboard
// Ranked groups by combined completed trees across current members.
// ---------------------------------------------------------------------------
export type GroupLeaderboardEntry = {
  rank: number;
  groupId: string;
  name: string;
  totalTrees: number;
  memberCount: number;
  isMember: boolean;
};

async function getGroupRanking(
  requesterId?: string,
  onlyMine = false
): Promise<Omit<GroupLeaderboardEntry, "rank">[]> {
  const groups = await prisma.group.findMany({
    where: onlyMine && requesterId ? { members: { some: { userId: requesterId } } } : {},
    select: {
      id: true,
      name: true,
      memberCount: true,
      members: { select: { userId: true } },
    },
  });

  if (groups.length === 0) return [];

  // One grouped count for every member across every group, instead of a query
  // per group.
  const allMemberIds = [...new Set(groups.flatMap((g) => g.members.map((m) => m.userId)))];
  const treeCounts = await getCompletedTreeCounts(allMemberIds);

  return groups
    .map((g) => ({
      groupId: g.id,
      name: g.name,
      totalTrees: g.members.reduce((sum, m) => sum + (treeCounts.get(m.userId) ?? 0), 0),
      memberCount: g.memberCount,
      isMember: requesterId ? g.members.some((m) => m.userId === requesterId) : false,
    }))
    .sort((a, b) => b.totalTrees - a.totalTrees || a.name.localeCompare(b.name));
}

export async function getGroupsLeaderboard(
  page: number,
  limit: number,
  scope: LeaderboardScope,
  requesterId: string
): Promise<{ entries: GroupLeaderboardEntry[]; total: number }> {
  if (scope === "none") return { entries: [], total: 0 };
  // Friends scope for groups = the groups you belong to.
  const ranked = await getGroupRanking(requesterId, scope === "friends");
  const start = (page - 1) * limit;

  const entries = ranked
    .slice(start, start + limit)
    .map((entry, idx) => ({ rank: start + idx + 1, ...entry }));

  return { entries, total: ranked.length };
}
