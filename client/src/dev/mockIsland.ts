/**
 * Dev mode's island API: your island (from the mock trees), the shop, saving
 * layouts, and a handful of generated neighbours to visit, like and rank
 * against. Uses the same rules as the server (src/shared/island.ts).
 */
import {
  CATALOG_BY_ID,
  type IslandLayout,
  type PlacedItem,
  type Tile,
  hashStr,
  isItemId,
  islandScore,
  layoutProblem,
  leavesForDay,
  MAX_EXPANSIONS,
  expandCost,
  expansionsOf,
  starterItems,
  treeSpecies,
} from '../../../src/shared/island';
import { storyKeepsakes, storyLeaves } from '../../../src/shared/story';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Reply = { status: number; data: Json };

export interface MockIslandState {
  layout: IslandLayout;
  spent: number;
  /** Owner ids you liked this week. */
  liked: string[];
  updatedAt: string;
}

/** The generated neighbours: their ids match the mock leaderboards and squads. */
export const NEIGHBOURS: { id: string; name: string }[] = [
  { id: 'x0', name: 'Priya Sharma' },
  { id: 'x1', name: 'Elena Vance' },
  { id: 'x3', name: 'Jonas Berg' },
  { id: 'x4', name: 'Marcus Thorne' },
  { id: 'x5', name: 'Mei Tanaka' },
  { id: 'x6', name: 'Omar Haddad' },
  { id: 'x7', name: 'Sofia Rossi' },
  { id: 'x8', name: "Liam O'Brien" },
  { id: 'x9', name: 'Hana Kim' },
  { id: 'x10', name: 'Diego Luna' },
  { id: 'x11', name: 'Ava Chen' },
  { id: 'u2', name: 'Priya Sharma' },
  { id: 'u3', name: 'Marcus Thorne' },
  { id: 'u4', name: 'Elena Vance' },
];

const SPECIES = ['oak', 'pine', 'birch', 'maple', 'palm'];
const pad = (n: number) => String(n).padStart(2, '0');
const dayStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function rng(seed: number) {
  let s = seed % 2147483647 || 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** A neighbour's island: their trees and a layout someone clearly cared about. */
export function neighbourIsland(id: string) {
  const r = rng(hashStr(id));
  const n = 40 + Math.floor(r() * 110);
  const trees = Array.from({ length: n }, (_, k) => {
    const d = new Date();
    d.setDate(d.getDate() - (n - k));
    const full = r() < 0.7;
    return {
      date: dayStr(d),
      stage: full ? 4 : 1 + Math.floor(r() * 3),
      glowLevel: Math.floor(r() * 5),
      species: r() < 0.5 ? SPECIES[Math.floor(r() * SPECIES.length)] : null,
      totalSessions: 1 + Math.floor(r() * 4),
      isBare: false,
    };
  });
  const used = new Set<string>(['0,0', '1,0']);
  const items: PlacedItem[] = [];
  const put = (item: PlacedItem['item'], at: Tile) => {
    const k = at.join(',');
    if (used.has(k) || Math.abs(at[0]) > 9 || Math.abs(at[1]) > 9) return;
    used.add(k);
    items.push({ uid: `${id}-${items.length}`, item, at });
  };
  for (const s of starterItems(n, 9)) put(s.item, s.at!);
  // a longer path, fenced on both sides, ending at a well
  const len = 3 + Math.floor(r() * 3);
  for (let k = 3; k < 3 + len; k++) {
    put('path', [1, k]);
    if (r() < 0.8) put('fence', [2, k]);
    if (r() < 0.8) put('fence', [0, k + 1]);
  }
  put('well', [1, 3 + len]);
  // flowers and bushes round the cabin, a second lantern pair
  for (let k = 0; k < 10; k++) put(r() < 0.6 ? 'flowers' : 'bush', [Math.round((r() - 0.5) * 10), Math.round((r() - 0.5) * 10)]);
  if (r() < 0.6) {
    put('lantern', [-2, 3]);
    put('lantern', [3, 2]);
  }
  if (r() < 0.5) put('bench', [-1, -2]);
  return { trees, bestStreak: 5 + Math.floor(r() * 30), layout: { v: 1, trees: {}, items } as IslandLayout };
}

/** Your trees, as the island counts them. */
function myTrees(d: Json) {
  return [...Object.values(d.trees as Record<string, Json>), d.today].filter((t: Json) => t.totalSessions > 0);
}

function ensure(d: Json): MockIslandState {
  if (!d.island) {
    d.island = {
      layout: { v: 1, trees: {}, items: starterItems(myTrees(d).length, d.streak.longestStreak) },
      spent: 0,
      liked: [],
      updatedAt: new Date().toISOString(),
    } satisfies MockIslandState;
  }
  return d.island;
}

const scoreFor = (ownerId: string, trees: Json[], layout: IslandLayout) =>
  islandScore(trees.map(t => ({ species: treeSpecies(t.date, t.species, ownerId) })), layout);

/** Likes a neighbour has this week: generated, plus yours. */
const neighbourLikes = (id: string, isl: MockIslandState) => (hashStr(id + 'likes') % 40) + (isl.liked.includes(id) ? 1 : 0);

function mine(d: Json) {
  const isl = ensure(d);
  const trees = myTrees(d);
  const seen: string[] = d.prefs?.story?.seen ?? [];
  const earned = trees.reduce((a: number, t: Json) => a + leavesForDay(t.stage, t.glowLevel), 0) + storyLeaves(seen, trees.length);
  // the story's keepsakes wait in storage
  for (const k of storyKeepsakes(seen, trees.length)) if (!isl.layout.items.some(i => i.item === k)) isl.layout.items.push({ uid: `k-${k}`, item: k, at: null });
  return {
    layout: isl.layout,
    leaves: { earned, spent: isl.spent, balance: earned - isl.spent },
    score: scoreFor('dev-me', trees, isl.layout),
    // nobody visits a dev island; pretend a few did
    likesThisWeek: 3,
    updatedAt: isl.updatedAt,
  };
}

const ok = (data: Json, status = 200): Reply => ({ status, data });
const fail = (status: number, code: string, message: string): Reply => ({ status, data: { error: { code, message } } });

export function islandRoute(method: string, path: string, body: Json, d: Json): Reply | null {
  if (!path.startsWith('/island')) return null;
  const isl = ensure(d);
  const touch = () => (isl.updatedAt = new Date().toISOString());

  if (method === 'GET' && path === '/island/me') return ok(mine(d));
  if (method === 'GET' && path === '/island/catalog') return ok({ items: Object.values(CATALOG_BY_ID) });

  if (method === 'POST' && path === '/island/me/buy') {
    if (!isItemId(body?.item)) return fail(400, 'VALIDATION_ERROR', 'Unknown item.');
    const spec = CATALOG_BY_ID[body.item as keyof typeof CATALOG_BY_ID];
    if (isl.layout.items.filter(i => i.item === spec.id).length >= spec.max) return fail(409, 'LIMIT_REACHED', 'Limit reached.');
    if (mine(d).leaves.balance < spec.cost) return fail(402, 'NOT_ENOUGH_LEAVES', 'Not enough leaves.');
    const uid = `dev-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    isl.layout = { ...isl.layout, items: [...isl.layout.items, { uid, item: spec.id, at: null }] };
    isl.spent += spec.cost;
    touch();
    return ok({ uid, island: mine(d) }, 201);
  }
  if (method === 'POST' && path === '/island/me/expand') {
    const level = expansionsOf(isl.layout);
    if (level >= MAX_EXPANSIONS) return fail(409, 'LIMIT_REACHED', 'As wide as the sky allows.');
    if (mine(d).leaves.balance < expandCost(level)) return fail(402, 'NOT_ENOUGH_LEAVES', 'Not enough leaves.');
    isl.layout = { ...isl.layout, expand: level + 1 };
    isl.spent += expandCost(level);
    touch();
    return ok(mine(d));
  }
  if (method === 'POST' && path === '/island/me/sell') {
    const it = isl.layout.items.find(i => i.uid === body?.uid);
    if (!it) return fail(404, 'NOT_FOUND', 'Not yours.');
    isl.layout = { ...isl.layout, items: isl.layout.items.filter(i => i.uid !== it.uid) };
    isl.spent = Math.max(0, isl.spent - Math.floor(CATALOG_BY_ID[it.item].cost / 2));
    touch();
    return ok(mine(d));
  }
  if (method === 'PUT' && path === '/island/me/layout') {
    const next = body?.layout as IslandLayout;
    const days = new Set<string>([...Object.keys(d.trees), d.today.date]);
    const problem = next ? layoutProblem({ ...next, expand: next.expand ?? 0 }, isl.layout.items, days, expansionsOf(isl.layout)) : 'No layout.';
    if (problem) return fail(400, 'INVALID_LAYOUT', problem);
    isl.layout = next;
    touch();
    return ok(mine(d));
  }
  if (method === 'GET' && path === '/island/board') {
    const me = mine(d);
    const rows = [
      { userId: 'dev-me', name: d.me.name, avatarUrl: d.me.avatarUrl ?? null, likesThisWeek: me.likesThisWeek, score: me.score.total },
      ...NEIGHBOURS.filter(n => n.id.startsWith('x')).map(n => {
        const g = neighbourIsland(n.id);
        return { userId: n.id, name: n.name, avatarUrl: null, likesThisWeek: neighbourLikes(n.id, isl), score: scoreFor(n.id, g.trees, g.layout).total };
      }),
    ];
    rows.sort((a, b) => b.likesThisWeek - a.likesThisWeek || b.score - a.score);
    return ok({ entries: rows.map((r, i) => ({ ...r, rank: i + 1, isCurrentUser: r.userId === 'dev-me' })) });
  }

  const visit = path.match(/^\/island\/([^/]+)$/);
  if (method === 'GET' && visit) {
    const id = decodeURIComponent(visit[1]);
    if (id === 'dev-me') {
      const trees = myTrees(d);
      return ok({
        owner: { id, name: d.me.name, avatarUrl: d.me.avatarUrl ?? null },
        trees,
        bestStreak: d.streak.longestStreak,
        layout: isl.layout,
        score: scoreFor(id, trees, isl.layout),
        likesThisWeek: 3,
        likedByMe: false,
        isMe: true,
      });
    }
    const who = NEIGHBOURS.find(n => n.id === id);
    if (!who) return fail(404, 'NOT_FOUND', 'That island isn’t open to visitors.');
    const g = neighbourIsland(id);
    return ok({
      owner: { id, name: who.name, avatarUrl: null },
      trees: g.trees,
      bestStreak: g.bestStreak,
      layout: g.layout,
      score: scoreFor(id, g.trees, g.layout),
      likesThisWeek: neighbourLikes(id, isl),
      likedByMe: isl.liked.includes(id),
      isMe: false,
    });
  }
  const like = path.match(/^\/island\/([^/]+)\/like$/);
  if (like && (method === 'PUT' || method === 'DELETE')) {
    const id = decodeURIComponent(like[1]);
    if (id === 'dev-me') return fail(400, 'INVALID_LAYOUT', 'You can’t like your own island.');
    isl.liked = method === 'PUT' ? [...new Set([...isl.liked, id])] : isl.liked.filter(x => x !== id);
    return ok({ likesThisWeek: neighbourLikes(id, isl), likedByMe: method === 'PUT' });
  }
  return null;
}
