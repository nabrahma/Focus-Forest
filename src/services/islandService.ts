import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { localDateKey } from "./treeService";
import {
  CATALOG_BY_ID,
  type IslandLayout,
  type ItemId,
  type PlacedItem,
  type ScoreBreakdown,
  emptyLayout,
  islandScore,
  layoutProblem,
  leavesForDay,
  MAX_EXPANSIONS,
  expandCost,
  expansionsOf,
  starterItems,
  treeSpecies,
  weekId,
} from "../shared/island";
import { storyKeepsakes, storyLeaves } from "../shared/story";

/**
 * Island building, server side. The rules live in src/shared/island.ts (the
 * client uses the same file); this keeps the ledger: what each user owns and
 * where it stands, leaves earned and spent, likes, and the score.
 *
 * Leaves earned are never stored: they are summed from the user's day trees
 * every time, so they can't drift from the trees themselves. Writes use the
 * row's updatedAt as an optimistic lock, so a purchase and a layout save
 * racing each other can't lose an item or spend leaves twice.
 */

export class IslandError extends Error {
  constructor(
    public code: "NOT_ENOUGH_LEAVES" | "LIMIT_REACHED" | "INVALID_LAYOUT" | "CONFLICT" | "NOT_FOUND",
    message: string
  ) {
    super(message);
  }
}

const dateStr = (d: Date) => d.toISOString().slice(0, 10);

interface TreeRow {
  date: Date;
  stage: number;
  glowLevel: number;
  species: string | null;
  totalSessions: number;
  isBare: boolean;
}

async function grownTrees(userId: string): Promise<TreeRow[]> {
  return prisma.dailyTree.findMany({
    where: { userId, totalSessions: { gt: 0 } },
    select: { date: true, stage: true, glowLevel: true, species: true, totalSessions: true, isBare: true },
    orderBy: { date: "asc" },
  });
}

function parseLayout(v: Prisma.JsonValue): IslandLayout {
  const l = v as unknown as IslandLayout;
  return l && l.v === 1 && Array.isArray(l.items) && l.trees ? l : emptyLayout();
}

const treeLeaves = (trees: TreeRow[]) => trees.reduce((a, t) => a + leavesForDay(t.stage, t.glowLevel), 0);

/** Chapters read, from the account's story save (see routes/userPreferences). */
async function chaptersRead(userId: string): Promise<string[]> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { preferences: true } });
  const seen = (u?.preferences as { story?: { seen?: unknown } } | null)?.story?.seen;
  return Array.isArray(seen) ? seen.filter((x): x is string => typeof x === "string") : [];
}

/** Leaves earned: every day's tree, plus what the story has paid (only for chapters the days really unlock). */
async function leavesEarned(userId: string, trees: TreeRow[]) {
  return treeLeaves(trees) + storyLeaves(await chaptersRead(userId), trees.length);
}

/**
 * The story's keepsakes land in storage (at: null) the first time the island
 * is opened after the chapter that gives them.
 */
async function withKeepsakes(userId: string, trees: TreeRow[], island: { updatedAt: Date; layout: Prisma.JsonValue; leavesSpent: number }) {
  const layout = parseLayout(island.layout);
  const due = storyKeepsakes(await chaptersRead(userId), trees.length).filter((k) => !layout.items.some((i) => i.item === k));
  if (!due.length) return null;
  const next: IslandLayout = { ...layout, items: [...layout.items, ...due.map((k) => ({ uid: `k-${k}`, item: k, at: null }))] };
  await prisma.island
    .updateMany({ where: { userId, updatedAt: island.updatedAt }, data: { layout: next as unknown as Prisma.InputJsonValue } })
    .catch(() => undefined);
  return prisma.island.findUniqueOrThrow({ where: { userId } });
}

function scoreOf(userId: string, trees: TreeRow[], layout: IslandLayout): ScoreBreakdown {
  return islandScore(
    trees.map(t => ({ species: treeSpecies(dateStr(t.date), t.species, userId) })),
    layout
  );
}

/** The user's island row, created on first use with their starter kit. */
async function ensureIsland(userId: string, trees?: TreeRow[]) {
  const existing = await prisma.island.findUnique({ where: { userId } });
  if (existing) return existing;
  const rows = trees ?? (await grownTrees(userId));
  const streak = await prisma.streak.findUnique({ where: { userId }, select: { longestStreak: true } });
  const layout: IslandLayout = { v: 1, trees: {}, items: starterItems(rows.length, streak?.longestStreak ?? 0) };
  try {
    return await prisma.island.create({
      data: { userId, layout: layout as unknown as Prisma.InputJsonValue, score: scoreOf(userId, rows, layout).total },
    });
  } catch (e) {
    // created by a concurrent request: use theirs
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return prisma.island.findUniqueOrThrow({ where: { userId } });
    }
    throw e;
  }
}

export interface MyIsland {
  layout: IslandLayout;
  leaves: { earned: number; spent: number; balance: number };
  score: ScoreBreakdown;
  likesThisWeek: number;
  updatedAt: string;
}

export async function getMyIsland(userId: string): Promise<MyIsland> {
  const trees = await grownTrees(userId);
  const first = await ensureIsland(userId, trees);
  const island = (await withKeepsakes(userId, trees, first)) ?? first;
  const layout = parseLayout(island.layout);
  const earned = await leavesEarned(userId, trees);
  const score = scoreOf(userId, trees, layout);
  if (score.total !== island.score) {
    // trees grow every day; keep the board's copy of the score fresh
    await prisma.island.update({ where: { userId }, data: { score: score.total } }).catch(() => undefined);
  }
  const likesThisWeek = await prisma.islandLike.count({ where: { ownerId: userId, week: weekId(new Date()) } });
  return {
    layout,
    leaves: { earned, spent: island.leavesSpent, balance: earned - island.leavesSpent },
    score,
    likesThisWeek,
    updatedAt: island.updatedAt.toISOString(),
  };
}

/** Write `layout` (and spent leaves) only if nobody else wrote since `seen`. */
async function commit(userId: string, seen: Date, layout: IslandLayout, leavesSpent: number, score: number) {
  const res = await prisma.island.updateMany({
    where: { userId, updatedAt: seen },
    data: { layout: layout as unknown as Prisma.InputJsonValue, leavesSpent, score },
  });
  if (res.count !== 1) throw new IslandError("CONFLICT", "Your island changed in another tab. Reload and try again.");
}

let uidCounter = 0;
const newUid = () => `${Date.now().toString(36)}${(uidCounter++ % 1296).toString(36).padStart(2, "0")}${Math.random().toString(36).slice(2, 6)}`;

/** Buy one item with leaves. It goes into storage (at: null) for the player to place. */
export async function buyItem(userId: string, item: ItemId): Promise<{ uid: string; island: MyIsland }> {
  const trees = await grownTrees(userId);
  const island = await ensureIsland(userId, trees);
  const layout = parseLayout(island.layout);
  const spec = CATALOG_BY_ID[item];
  if (spec.keepsake) throw new IslandError("LIMIT_REACHED", `${spec.name} isn't for sale: the story gives it.`);
  if (layout.items.filter(i => i.item === item).length >= spec.max) {
    throw new IslandError("LIMIT_REACHED", `An island can hold ${spec.max} of these.`);
  }
  const balance = (await leavesEarned(userId, trees)) - island.leavesSpent;
  if (balance < spec.cost) throw new IslandError("NOT_ENOUGH_LEAVES", `${spec.name} costs ${spec.cost} leaves; you have ${balance}.`);
  const uid = newUid();
  const next: IslandLayout = { ...layout, items: [...layout.items, { uid, item, at: null }] };
  await commit(userId, island.updatedAt, next, island.leavesSpent + spec.cost, scoreOf(userId, trees, next).total);
  return { uid, island: await getMyIsland(userId) };
}

/** Buy one more ring of land. */
export async function expandIsland(userId: string): Promise<MyIsland> {
  const trees = await grownTrees(userId);
  const island = await ensureIsland(userId, trees);
  const layout = parseLayout(island.layout);
  const level = expansionsOf(layout);
  if (level >= MAX_EXPANSIONS) throw new IslandError("LIMIT_REACHED", "Your island is as wide as the sky allows.");
  const cost = expandCost(level);
  const balance = (await leavesEarned(userId, trees)) - island.leavesSpent;
  if (balance < cost) throw new IslandError("NOT_ENOUGH_LEAVES", `Expanding costs ${cost} leaves; you have ${balance}.`);
  const next: IslandLayout = { ...layout, expand: level + 1 };
  await commit(userId, island.updatedAt, next, island.leavesSpent + cost, scoreOf(userId, trees, next).total);
  return getMyIsland(userId);
}

/** Sell an item back for half its price. */
export async function sellItem(userId: string, uid: string): Promise<MyIsland> {
  const trees = await grownTrees(userId);
  const island = await ensureIsland(userId, trees);
  const layout = parseLayout(island.layout);
  const it = layout.items.find(i => i.uid === uid);
  if (!it) throw new IslandError("NOT_FOUND", "That item isn't on your island.");
  if (CATALOG_BY_ID[it.item].keepsake) throw new IslandError("LIMIT_REACHED", "Keepsakes stay. Put it in storage instead.");
  const refund = Math.floor(CATALOG_BY_ID[it.item].cost / 2);
  const next: IslandLayout = { ...layout, items: layout.items.filter(i => i.uid !== uid) };
  await commit(userId, island.updatedAt, next, Math.max(0, island.leavesSpent - refund), scoreOf(userId, trees, next).total);
  return getMyIsland(userId);
}

/**
 * Days whose tree may be placed: every day with a tree record (withered ones
 * stand on the island too), plus today, which has a plot before its first session.
 */
async function placeableDays(userId: string): Promise<Set<string>> {
  const [rows, user] = await Promise.all([
    prisma.dailyTree.findMany({ where: { userId }, select: { date: true } }),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { utcOffset: true } }),
  ]);
  const days = new Set(rows.map(r => dateStr(r.date)));
  days.add(dateStr(localDateKey(new Date(), user.utcOffset)));
  return days;
}

/** Save where everything stands. Items must be exactly the ones owned. */
export async function saveLayout(userId: string, next: IslandLayout): Promise<MyIsland> {
  const trees = await grownTrees(userId);
  const island = await ensureIsland(userId, trees);
  const owned: PlacedItem[] = parseLayout(island.layout).items;
  const current = parseLayout(island.layout);
  const problem = layoutProblem({ ...next, expand: next.expand ?? 0 }, owned, await placeableDays(userId), current.expand ?? 0);
  if (problem) throw new IslandError("INVALID_LAYOUT", problem);
  await commit(userId, island.updatedAt, next, island.leavesSpent, scoreOf(userId, trees, next).total);
  return getMyIsland(userId);
}

// ── Visiting, likes, the board ───────────────────────────────────────────────

export interface VisitIsland {
  owner: { id: string; name: string; avatarUrl: string | null };
  trees: { date: string; stage: number; glowLevel: number; species: string | null; totalSessions: number; isBare: boolean }[];
  bestStreak: number;
  layout: IslandLayout;
  score: ScoreBreakdown;
  likesThisWeek: number;
  likedByMe: boolean;
  isMe: boolean;
}

/** Anyone's island, read-only. Private users' islands are only theirs to see. */
export async function visitIsland(viewerId: string, ownerId: string): Promise<VisitIsland> {
  const owner = await prisma.user.findUnique({ where: { id: ownerId }, select: { id: true, name: true, avatarUrl: true, isPrivate: true } });
  if (!owner || (owner.isPrivate && owner.id !== viewerId)) throw new IslandError("NOT_FOUND", "That island isn't open to visitors.");
  const trees = await grownTrees(ownerId);
  const island = await ensureIsland(ownerId, trees);
  const layout = parseLayout(island.layout);
  const week = weekId(new Date());
  const [likesThisWeek, mine, streak] = await Promise.all([
    prisma.islandLike.count({ where: { ownerId, week } }),
    prisma.islandLike.findUnique({ where: { likerId_ownerId_week: { likerId: viewerId, ownerId, week } } }),
    prisma.streak.findUnique({ where: { userId: ownerId }, select: { longestStreak: true } }),
  ]);
  return {
    owner: { id: owner.id, name: owner.name, avatarUrl: owner.avatarUrl },
    trees: trees.map(t => ({ ...t, date: dateStr(t.date) })),
    bestStreak: streak?.longestStreak ?? 0,
    layout,
    score: scoreOf(ownerId, trees, layout),
    likesThisWeek,
    likedByMe: !!mine,
    isMe: owner.id === viewerId,
  };
}

/** Like (or unlike) someone's island for this week. Your own doesn't count. */
export async function setLike(viewerId: string, ownerId: string, liked: boolean): Promise<{ likesThisWeek: number; likedByMe: boolean }> {
  if (viewerId === ownerId) throw new IslandError("INVALID_LAYOUT", "You can't like your own island.");
  const owner = await prisma.user.findUnique({ where: { id: ownerId }, select: { isPrivate: true } });
  if (!owner || owner.isPrivate) throw new IslandError("NOT_FOUND", "That island isn't open to visitors.");
  const week = weekId(new Date());
  const key = { likerId_ownerId_week: { likerId: viewerId, ownerId, week } };
  if (liked) {
    await prisma.islandLike.upsert({ where: key, create: { likerId: viewerId, ownerId, week }, update: {} });
  } else {
    await prisma.islandLike.deleteMany({ where: { likerId: viewerId, ownerId, week } });
  }
  const likesThisWeek = await prisma.islandLike.count({ where: { ownerId, week } });
  return { likesThisWeek, likedByMe: liked };
}

export interface IslandBoardEntry {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  likesThisWeek: number;
  score: number;
  isCurrentUser: boolean;
}

/**
 * Best islands this week: most likes first, then the higher score. Islands
 * with no likes yet still rank by score, so the board is never empty.
 */
export async function getIslandBoard(viewerId: string, limit = 20): Promise<IslandBoardEntry[]> {
  const week = weekId(new Date());
  const liked = await prisma.islandLike.groupBy({ by: ["ownerId"], where: { week }, _count: { _all: true } });
  const likes = new Map(liked.map(l => [l.ownerId, l._count._all]));
  const top = await prisma.island.findMany({
    where: { user: { isPrivate: false } },
    orderBy: { score: "desc" },
    take: limit * 3,
    select: { userId: true, score: true },
  });
  const ids = new Set([...top.map(t => t.userId), ...likes.keys()]);
  const rows = await prisma.island.findMany({
    where: { userId: { in: [...ids] }, user: { isPrivate: false } },
    select: { userId: true, score: true, user: { select: { name: true, avatarUrl: true } } },
  });
  return rows
    .map(r => ({ userId: r.userId, name: r.user.name, avatarUrl: r.user.avatarUrl, likesThisWeek: likes.get(r.userId) ?? 0, score: r.score }))
    .sort((a, b) => b.likesThisWeek - a.likesThisWeek || b.score - a.score)
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1, isCurrentUser: r.userId === viewerId }));
}
