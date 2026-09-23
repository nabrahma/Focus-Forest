"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateSoloLeaderboard = updateSoloLeaderboard;
exports.updateGroupsLeaderboard = updateGroupsLeaderboard;
exports.getSoloLeaderboard = getSoloLeaderboard;
exports.getGroupsLeaderboard = getGroupsLeaderboard;
const redis_1 = require("../lib/redis");
const prisma_1 = require("../lib/prisma");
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
async function updateSoloLeaderboard(userId) {
    if (!redis_1.redis)
        return;
    const user = await prisma_1.prisma.user.findUnique({
        where: { id: userId },
        select: { isPrivate: true },
    });
    if (!user) {
        throw new Error(`User ${userId} not found`);
    }
    if (user.isPrivate) {
        await redis_1.redis.zrem(SOLO_KEY, userId);
        return;
    }
    const count = await prisma_1.prisma.dailyTree.count({
        where: { userId, stage: 4 },
    });
    await redis_1.redis.zadd(SOLO_KEY, { score: count, member: userId });
}
// ---------------------------------------------------------------------------
// updateGroupsLeaderboard
// Recomputes all group forest sizes and rewrites them in one pass.
// ---------------------------------------------------------------------------
async function updateGroupsLeaderboard() {
    const client = redis_1.redis;
    if (!client)
        return;
    const rows = await getGroupRanking();
    if (rows.length === 0)
        return;
    await Promise.all(rows.map((row) => client.zadd(GROUPS_KEY, { score: row.totalTrees, member: row.groupId })));
}
// ---------------------------------------------------------------------------
// Ranking helpers (PostgreSQL)
// ---------------------------------------------------------------------------
/**
 * Completed-tree counts (stage 4) keyed by userId. Users with zero completed
 * trees are absent from the map.
 */
async function getCompletedTreeCounts(userIds) {
    const grouped = await prisma_1.prisma.dailyTree.groupBy({
        by: ["userId"],
        where: {
            stage: 4,
            ...(userIds ? { userId: { in: userIds } } : {}),
        },
        _count: { _all: true },
    });
    return new Map(grouped.map((g) => [g.userId, g._count._all]));
}
/**
 * PRD 3.11 "Friends" = everyone who shares at least one group with the
 * requester, plus the requester themselves.
 */
async function getFriendIds(userId) {
    const memberships = await prisma_1.prisma.groupMember.findMany({
        where: { group: { members: { some: { userId } } } },
        select: { userId: true },
    });
    return [...new Set([userId, ...memberships.map((m) => m.userId)])];
}
async function getSoloLeaderboard(page, limit, scope, requesterId) {
    if (scope === "none") {
        return { entries: [], total: 0 };
    }
    // Private users opted out of rankings — except that you always see yourself
    // among your friends.
    const where = scope === "friends"
        ? {
            id: { in: await getFriendIds(requesterId) },
            OR: [{ isPrivate: false }, { id: requesterId }],
        }
        : { isPrivate: false };
    const users = await prisma_1.prisma.user.findMany({
        where,
        select: {
            id: true,
            name: true,
            avatarUrl: true,
            streak: { select: { currentStreak: true } },
        },
    });
    if (users.length === 0)
        return { entries: [], total: 0 };
    const treeCounts = await getCompletedTreeCounts(users.map((u) => u.id));
    const ranked = users
        .map((u) => ({
        userId: u.id,
        name: u.name,
        avatarUrl: u.avatarUrl,
        totalTrees: treeCounts.get(u.id) ?? 0,
        currentStreak: u.streak?.currentStreak ?? 0,
        isCurrentUser: u.id === requesterId,
    }))
        // Trees first, then streak, then name — a stable order so pagination
        // does not shuffle rows between pages.
        .sort((a, b) => b.totalTrees - a.totalTrees ||
        b.currentStreak - a.currentStreak ||
        a.name.localeCompare(b.name));
    const start = (page - 1) * limit;
    const entries = ranked
        .slice(start, start + limit)
        .map((entry, idx) => ({ rank: start + idx + 1, ...entry }));
    return { entries, total: ranked.length };
}
async function getGroupRanking(requesterId, onlyMine = false) {
    const groups = await prisma_1.prisma.group.findMany({
        where: onlyMine && requesterId ? { members: { some: { userId: requesterId } } } : {},
        select: {
            id: true,
            name: true,
            memberCount: true,
            members: { select: { userId: true } },
        },
    });
    if (groups.length === 0)
        return [];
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
async function getGroupsLeaderboard(page, limit, scope, requesterId) {
    if (scope === "none")
        return { entries: [], total: 0 };
    // Friends scope for groups = the groups you belong to.
    const ranked = await getGroupRanking(requesterId, scope === "friends");
    const start = (page - 1) * limit;
    const entries = ranked
        .slice(start, start + limit)
        .map((entry, idx) => ({ rank: start + idx + 1, ...entry }));
    return { entries, total: ranked.length };
}
//# sourceMappingURL=leaderboardService.js.map