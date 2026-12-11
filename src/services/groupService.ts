import { randomInt } from "crypto";
import { prisma, isUniqueViolation } from "../lib/prisma";
import { localDateKey } from "./treeService";

/** PRD: a group holds at most this many members. */
export const MAX_GROUP_MEMBERS = 5;

// ---------------------------------------------------------------------------
// Invite codes — 6 characters from A-Z / 0-9, drawn with a CSPRNG (they gate
// access to a group, so Math.random is not good enough).
// ---------------------------------------------------------------------------
const CODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

function generateInviteCode(): string {
  return Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
}

// ---------------------------------------------------------------------------
// createGroup
// Creates a new group with the creating user as admin and first member.
// The unique index on invite_code is the collision check: on a clash, retry
// with a fresh code instead of racing a separate lookup.
// ---------------------------------------------------------------------------
export async function createGroup(userId: string, name: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const group = await tx.group.create({
          data: { name, adminUserId: userId, inviteCode: generateInviteCode(), memberCount: 1 },
        });
        await tx.groupMember.create({ data: { groupId: group.id, userId } });
        return group;
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  throw new Error("Failed to generate a unique invite code.");
}

/** UTC-midnight key of each user's local "today", keyed by userId. */
function localTodayByUser(members: { userId: string; utcOffset: number }[], now = new Date()) {
  return new Map(members.map((m) => [m.userId, localDateKey(now, m.utcOffset)]));
}

/** Trees for each user's own local today, in one query. */
async function findTodayTrees(todayByUser: Map<string, Date>) {
  if (todayByUser.size === 0) return [];
  return prisma.dailyTree.findMany({
    where: { OR: [...todayByUser].map(([userId, date]) => ({ userId, date })) },
    select: { userId: true, stage: true, totalSessions: true },
  });
}

// ---------------------------------------------------------------------------
// joinGroup
// Validates the invite code and adds the user as a member.
// Business rules:
//   - 404 if invite code not found
//   - 409 if user is already a member
//   - 403 if group is already at max capacity (5 members)
// ---------------------------------------------------------------------------
export type JoinGroupError =
  | { code: "INVALID_INVITE_CODE" }
  | { code: "ALREADY_MEMBER" }
  | { code: "GROUP_FULL" };

export type JoinGroupResult =
  | { ok: true; group: { id: string; name: string; memberCount: number } }
  | { ok: false; error: JoinGroupError };

export async function joinGroup(userId: string, inviteCode: string): Promise<JoinGroupResult> {
  const group = await prisma.group.findUnique({ where: { inviteCode } });
  if (!group) {
    return { ok: false, error: { code: "INVALID_INVITE_CODE" } };
  }

  // Capacity check and increment are one conditional UPDATE inside the
  // transaction, so two simultaneous joins cannot push a group past the cap.
  // The (group_id, user_id) unique index catches a double join.
  try {
    const joined = await prisma.$transaction(async (tx) => {
      const { count } = await tx.group.updateMany({
        where: { id: group.id, memberCount: { lt: MAX_GROUP_MEMBERS } },
        data: { memberCount: { increment: 1 } },
      });
      if (count === 0) return false;
      await tx.groupMember.create({ data: { groupId: group.id, userId } });
      return true;
    });
    if (!joined) return { ok: false, error: { code: "GROUP_FULL" } };
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, error: { code: "ALREADY_MEMBER" } };
    throw err;
  }

  const updated = await prisma.group.findUniqueOrThrow({
    where: { id: group.id },
    select: { id: true, name: true, memberCount: true },
  });

  return { ok: true, group: updated };
}

// ---------------------------------------------------------------------------
// getGroupDetails
// Returns group info + member list + forest stats.
// 404 if group not found. 403 if requesting user is not a member.
// Forest stats: count of daily_trees with stage=4 across all current members.
// ---------------------------------------------------------------------------
export type GetGroupError =
  | { code: "GROUP_NOT_FOUND" }
  | { code: "FORBIDDEN" };

export type GroupMemberDetail = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  currentStreak: number;
  joinedAt: Date;
};

export type GroupDetails = {
  id: string;
  name: string;
  inviteCode: string;
  memberCount: number;
  adminUserId: string;
  createdAt: Date;
  members: GroupMemberDetail[];
  forestStats: { totalCompletedTrees: number };
};

export type GetGroupResult =
  | { ok: true; group: GroupDetails }
  | { ok: false; error: GetGroupError };

export async function getGroupDetails(
  groupId: string,
  requestingUserId: string
): Promise<GetGroupResult> {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    include: {
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              streak: { select: { currentStreak: true } },
            },
          },
        },
        orderBy: { joinedAt: "asc" },
      },
    },
  });

  if (!group) {
    return { ok: false, error: { code: "GROUP_NOT_FOUND" } };
  }

  // Auth guard: requester must be a member
  const isMember = group.members.some((m) => m.userId === requestingUserId);
  if (!isMember) {
    return { ok: false, error: { code: "FORBIDDEN" } };
  }

  // Collect all member user IDs for forest stats query
  const memberUserIds = group.members.map((m) => m.userId);

  // Count all daily_trees at stage=4 across members (all time)
  const totalCompletedTrees = await prisma.dailyTree.count({
    where: {
      userId: { in: memberUserIds },
      stage: 4,
    },
  });

  const members: GroupMemberDetail[] = group.members.map((m) => ({
    userId: m.user.id,
    name: m.user.name,
    avatarUrl: m.user.avatarUrl,
    currentStreak: m.user.streak?.currentStreak ?? 0,
    joinedAt: m.joinedAt,
  }));

  return {
    ok: true,
    group: {
      id: group.id,
      name: group.name,
      inviteCode: group.inviteCode,
      memberCount: group.memberCount,
      adminUserId: group.adminUserId,
      createdAt: group.createdAt,
      members,
      forestStats: { totalCompletedTrees },
    },
  };
}

// ---------------------------------------------------------------------------
// getGroupCalendar
// Returns the group's collective daily output per member.
// Each day shows every member who had a daily_tree row that day.
// 404 if group not found. 403 if requesting user is not a member.
// ---------------------------------------------------------------------------
export type CalendarDayMember = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  stage: number;
  glowLevel: number;
  totalSessions: number;
  currentStreak: number;
  species: string | null;
};

export type CalendarDay = {
  date: string; // "YYYY-MM-DD"
  members: CalendarDayMember[];
};

export type GetGroupCalendarResult =
  | { ok: true; days: CalendarDay[] }
  | { ok: false; error: GetGroupError };

export async function getGroupCalendar(
  groupId: string,
  requestingUserId: string,
  month?: number,
  year?: number
): Promise<GetGroupCalendarResult> {
  // Fetch group and members
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    include: {
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              streak: { select: { currentStreak: true } },
            },
          },
        },
      },
    },
  });

  if (!group) {
    return { ok: false, error: { code: "GROUP_NOT_FOUND" } };
  }

  const isMember = group.members.some((m) => m.userId === requestingUserId);
  if (!isMember) {
    return { ok: false, error: { code: "FORBIDDEN" } };
  }

  const memberUserIds = group.members.map((m) => m.userId);

  // Build date range filter
  let dateFilter: { gte?: Date; lte?: Date } | undefined;
  if (month !== undefined && year !== undefined) {
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 0)); // last day of the month
    dateFilter = { gte: start, lte: end };
  } else if (year !== undefined) {
    dateFilter = {
      gte: new Date(Date.UTC(year, 0, 1)),
      lte: new Date(Date.UTC(year, 11, 31)),
    };
  }

  // Fetch all relevant daily_trees for all members
  const trees = await prisma.dailyTree.findMany({
    where: {
      userId: { in: memberUserIds },
      ...(dateFilter ? { date: dateFilter } : {}),
    },
    orderBy: { date: "asc" },
    select: {
      userId: true,
      date: true,
      stage: true,
      glowLevel: true,
      totalSessions: true,
      species: true,
    },
  });

  // Build a lookup for member info (userId → { name, avatarUrl, currentStreak })
  const memberInfoMap = new Map(
    group.members.map((m) => [
      m.userId,
      {
        name: m.user.name,
        avatarUrl: m.user.avatarUrl,
        currentStreak: m.user.streak?.currentStreak ?? 0,
      },
    ])
  );

  // Pivot trees by date
  const dayMap = new Map<string, CalendarDayMember[]>();

  for (const tree of trees) {
    const dateStr = tree.date.toISOString().slice(0, 10);
    const info = memberInfoMap.get(tree.userId);
    if (!info) continue;

    if (!dayMap.has(dateStr)) {
      dayMap.set(dateStr, []);
    }

    dayMap.get(dateStr)!.push({
      userId: tree.userId,
      name: info.name,
      avatarUrl: info.avatarUrl,
      stage: tree.stage,
      glowLevel: tree.glowLevel,
      totalSessions: tree.totalSessions,
      currentStreak: info.currentStreak,
      species: tree.species ?? null,
    });
  }

  // Sort days descending (most recent first), members stable within each day
  const days: CalendarDay[] = Array.from(dayMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, members]) => ({ date, members }));

  return { ok: true, days };
}

// ---------------------------------------------------------------------------
// removeMember
// Self-leave (always allowed) OR admin removes another member.
// Returns error codes for route handler to map to HTTP status.
// ---------------------------------------------------------------------------
export type RemoveMemberError =
  | { code: "GROUP_NOT_FOUND" }
  | { code: "FORBIDDEN" }
  | { code: "NOT_FOUND" }; // target is not a member

export type RemoveMemberResult =
  | { ok: true }
  | { ok: false; error: RemoveMemberError };

export async function removeMember(
  groupId: string,
  targetUserId: string,
  requestingUserId: string
): Promise<RemoveMemberResult> {
  const group = await prisma.group.findUnique({ where: { id: groupId } });

  if (!group) {
    return { ok: false, error: { code: "GROUP_NOT_FOUND" } };
  }

  const isSelf = requestingUserId === targetUserId;
  const isAdmin = group.adminUserId === requestingUserId;

  // Only self or admin can remove
  if (!isSelf && !isAdmin) {
    return { ok: false, error: { code: "FORBIDDEN" } };
  }

  const removed = await prisma.$transaction(async (tx) => {
    const { count } = await tx.groupMember.deleteMany({ where: { groupId, userId: targetUserId } });
    if (count === 0) return false;

    // The admin leaving must not strand the group without one: hand it to the
    // longest-standing member, or delete it if nobody is left.
    if (targetUserId === group.adminUserId) {
      const successor = await tx.groupMember.findFirst({
        where: { groupId },
        orderBy: { joinedAt: "asc" },
        select: { userId: true },
      });
      if (!successor) {
        await tx.group.delete({ where: { id: groupId } });
        return true;
      }
      await tx.group.update({
        where: { id: groupId },
        data: { adminUserId: successor.userId, memberCount: { decrement: 1 } },
      });
      return true;
    }

    await tx.group.update({ where: { id: groupId }, data: { memberCount: { decrement: 1 } } });
    return true;
  });

  return removed ? { ok: true } : { ok: false, error: { code: "NOT_FOUND" } };
}

// ---------------------------------------------------------------------------
// getUserGroups
// Returns all groups the authenticated user belongs to (for sidebar list).
// Includes activeMemberCount (members with sessions today) and isAdmin flag.
// ---------------------------------------------------------------------------
export type UserGroupSummary = {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  activeMemberCount: number;
  isAdmin: boolean;
};

export async function getUserGroups(userId: string): Promise<UserGroupSummary[]> {
  const memberships = await prisma.groupMember.findMany({
    where: { userId },
    orderBy: { joinedAt: "asc" },
    select: {
      group: {
        select: {
          id: true,
          name: true,
          memberCount: true,
          adminUserId: true,
          members: { select: { userId: true, user: { select: { utcOffset: true } } } },
        },
      },
    },
  });

  // "Active today" = the member has sessions on their own local today. One
  // query covers every member of every group.
  const todayByUser = localTodayByUser(
    memberships.flatMap(({ group }) =>
      group.members.map((m) => ({ userId: m.userId, utcOffset: m.user.utcOffset }))
    )
  );
  const activeToday = new Set(
    (await findTodayTrees(todayByUser)).filter((t) => t.totalSessions > 0).map((t) => t.userId)
  );

  return memberships.map(({ group }) => ({
    id: group.id,
    name: group.name,
    description: null, // Not in schema yet, placeholder for future
    memberCount: group.memberCount,
    activeMemberCount: group.members.filter((m) => activeToday.has(m.userId)).length,
    isAdmin: group.adminUserId === userId,
  }));
}

// ---------------------------------------------------------------------------
// getGroupStats
// Returns aggregate stat tiles for the selected group.
// Guard: user must be a member.
// ---------------------------------------------------------------------------
export type GroupStats = {
  totalMinutes: number;
  treesCompleted: number;
  sessions: number;
  todayTreeCount: number;
};

export type GetGroupStatsError =
  | { code: "GROUP_NOT_FOUND" }
  | { code: "NOT_GROUP_MEMBER" };

export type GetGroupStatsResult =
  | { ok: true; stats: GroupStats }
  | { ok: false; error: GetGroupStatsError };

export async function getGroupStats(
  groupId: string,
  requestingUserId: string
): Promise<GetGroupStatsResult> {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    include: {
      members: {
        select: { userId: true, user: { select: { utcOffset: true } } },
      },
    },
  });

  if (!group) {
    return { ok: false, error: { code: "GROUP_NOT_FOUND" } };
  }

  // Auth guard: requester must be a member
  const isMember = group.members.some((m) => m.userId === requestingUserId);
  if (!isMember) {
    return { ok: false, error: { code: "NOT_GROUP_MEMBER" } };
  }

  const memberUserIds = group.members.map((m) => m.userId);
  const completed = { userId: { in: memberUserIds }, state: "completed" as const };

  const todayByUser = localTodayByUser(
    group.members.map((m) => ({ userId: m.userId, utcOffset: m.user.utcOffset }))
  );

  const [sessionAgg, treesCompleted, todayTrees] = await Promise.all([
    prisma.session.aggregate({ where: completed, _sum: { focusMinutes: true }, _count: { _all: true } }),
    prisma.dailyTree.count({ where: { userId: { in: memberUserIds }, stage: 4 } }),
    findTodayTrees(todayByUser),
  ]);

  return {
    ok: true,
    stats: {
      totalMinutes: sessionAgg._sum.focusMinutes ?? 0,
      treesCompleted,
      sessions: sessionAgg._count._all,
      // Members whose tree for their local today has reached stage 1+.
      todayTreeCount: todayTrees.filter((t) => t.stage >= 1).length,
    },
  };
}

// ---------------------------------------------------------------------------
// getMemberStatus
// Returns real-time member status for the Members table.
// Guard: user must be a member.
// ---------------------------------------------------------------------------
export type MemberStatus = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  status: "focus_session" | "afk";
  personalStreak: number;
  contribution: number;
};

export type GetMemberStatusError =
  | { code: "GROUP_NOT_FOUND" }
  | { code: "NOT_GROUP_MEMBER" };

export type GetMemberStatusResult =
  | { ok: true; members: MemberStatus[] }
  | { ok: false; error: GetMemberStatusError };

/** How long past its planned end a session still shows as "in focus". */
const ACTIVE_SESSION_GRACE_MS = 10 * 60 * 1000;

export async function getMemberStatus(
  groupId: string,
  requestingUserId: string
): Promise<GetMemberStatusResult> {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    include: {
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              streak: { select: { currentStreak: true } },
            },
          },
        },
        orderBy: { joinedAt: "asc" },
      },
    },
  });

  if (!group) {
    return { ok: false, error: { code: "GROUP_NOT_FOUND" } };
  }

  // Auth guard: requester must be a member
  const isMember = group.members.some((m) => m.userId === requestingUserId);
  if (!isMember) {
    return { ok: false, error: { code: "NOT_GROUP_MEMBER" } };
  }

  const memberUserIds = group.members.map((m) => m.userId);

  // A session only counts as "in focus" until shortly after its planned end —
  // a timer abandoned by closing the tab stays `active` in the DB until the
  // cleanup job runs, and must not show the member as focusing for hours.
  const focusCutoff = new Date(Date.now() - ACTIVE_SESSION_GRACE_MS);

  const [activeSessions, contributions] = await Promise.all([
    prisma.session.findMany({
      where: { userId: { in: memberUserIds }, state: "active", expectedEndAt: { gte: focusCutoff } },
      select: { userId: true },
    }),
    prisma.session.groupBy({
      by: ["userId"],
      where: { userId: { in: memberUserIds }, state: "completed" },
      _sum: { focusMinutes: true },
    }),
  ]);

  const focusing = new Set(activeSessions.map((s) => s.userId));
  const minutesByUser = new Map(contributions.map((c) => [c.userId, c._sum.focusMinutes ?? 0]));

  const members: MemberStatus[] = group.members.map((member) => ({
    userId: member.user.id,
    name: member.user.name,
    avatarUrl: member.user.avatarUrl,
    status: focusing.has(member.user.id) ? "focus_session" : "afk",
    personalStreak: member.user.streak?.currentStreak ?? 0,
    contribution: minutesByUser.get(member.user.id) ?? 0,
  }));

  return { ok: true, members };
}

// ---------------------------------------------------------------------------
// deleteGroup
// Admin-only: deletes the entire group and all members.
// ---------------------------------------------------------------------------
export type DeleteGroupError =
  | { code: "GROUP_NOT_FOUND" }
  | { code: "NOT_GROUP_ADMIN" };

export type DeleteGroupResult =
  | { ok: true }
  | { ok: false; error: DeleteGroupError };

export async function deleteGroup(
  groupId: string,
  requestingUserId: string
): Promise<DeleteGroupResult> {
  const group = await prisma.group.findUnique({ where: { id: groupId } });

  if (!group) {
    return { ok: false, error: { code: "GROUP_NOT_FOUND" } };
  }

  // Only admin can delete
  if (group.adminUserId !== requestingUserId) {
    return { ok: false, error: { code: "NOT_GROUP_ADMIN" } };
  }

  // group_members rows go with it (ON DELETE CASCADE).
  await prisma.group.delete({ where: { id: groupId } });

  return { ok: true };
}
