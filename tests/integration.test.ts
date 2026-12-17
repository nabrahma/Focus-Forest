/**
 * Integration tests — the real routers and services against a real PostgreSQL.
 *
 * Needs a DISPOSABLE database (every table is wiped):
 *   TEST_DATABASE_URL=postgresql://postgres:test@localhost:55432/ff npm run test:integration
 * e.g. with `docker run --rm -e POSTGRES_PASSWORD=test -e POSTGRES_DB=ff -p 55432:5432 postgres:16-alpine`
 * and `npx prisma migrate deploy` against it first.
 *
 * Sign-in is the real Better Auth against the same database. makeUser() gives
 * each test user a session whose token is the user id, so `api(..., userId)`
 * sends "Bearer <userId>"; the auth tests below sign up and log in for real.
 * No request leaves the machine.
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";

const TEST_DB = process.env.TEST_DATABASE_URL;
const skip = TEST_DB ? false : "TEST_DATABASE_URL not set";

// Point everything at test infrastructure *before* any app module loads.
if (TEST_DB) {
  process.env.DATABASE_URL = TEST_DB;
  process.env.DIRECT_URL = TEST_DB;
  // Empty, not deleted: @prisma/client loads .env into any variable left unset.
  process.env.REDIS_URL = "";
  process.env.UPSTASH_REDIS_REST_URL = "";
  process.env.UPSTASH_REDIS_REST_TOKEN = "";
}

type Json = Record<string, any>;
let base = "";
let api: (method: string, path: string, userId?: string, body?: unknown) => Promise<{ status: number; body: Json }>;
let prisma: typeof import("../src/lib/prisma").prisma;
let runMidnightReset: typeof import("../src/jobs/midnightReset").runMidnightReset;
const servers: http.Server[] = [];

function listen(server: http.Server): Promise<string> {
  servers.push(server);
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`))
  );
}

before(async () => {
  if (skip) return;

  const express = (await import("express")).default;
  const cookieParser = (await import("cookie-parser")).default;
  ({ prisma } = await import("../src/lib/prisma"));
  ({ runMidnightReset } = await import("../src/jobs/midnightReset"));

  // Same mounting as src/index.ts, without the cron or the listener.
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/v1/auth", (await import("../src/routes/auth")).default);
  app.use("/api/v1/sessions", (await import("../src/routes/sessions")).default);
  app.use("/api/v1/stats", (await import("../src/routes/stats")).default);
  app.use("/api/v1/trees", (await import("../src/routes/trees")).default);
  app.use("/api/v1/groups", (await import("../src/routes/groups")).default);
  app.use("/api/v1/leaderboard", (await import("../src/routes/leaderboard")).default);
  app.use("/api/v1/island", (await import("../src/routes/island")).default);
  app.use("/api/v1/user", (await import("../src/routes/userPreferences")).default);
  app.use("/api/v1/telemetry", (await import("../src/routes/telemetry")).default);
  app.use((_req: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }) =>
    res.status(404).json({ error: { code: "NOT_FOUND" } })
  );
  base = await listen(http.createServer(app));

  api = async (method, path, userId, body) => {
    const res = await fetch(`${base}/api/v1${path}`, {
      method,
      headers: {
        ...(userId ? { authorization: `Bearer ${userId}` } : {}),
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : {} };
  };
});

after(async () => {
  await prisma?.$disconnect();
  for (const s of servers) s.close();
});

beforeEach(async () => {
  if (skip) return;
  await prisma.$executeRawUnsafe(
    `TRUNCATE "users", "sessions", "daily_trees", "streaks", "groups", "group_members", "islands", "island_likes", "auth_sessions", "auth_accounts", "auth_verifications", "avatars" CASCADE`
  );
});

async function makeUser(overrides: Partial<{ name: string; utcOffset: number; isPrivate: boolean; createdAt: Date }> = {}) {
  const id = randomUUID();
  await prisma.user.create({
    data: { id, email: `${id}@test.dev`, name: overrides.name ?? `user-${id.slice(0, 4)}`, ...overrides },
  });
  // A live session whose token is the id: requests authenticate as "Bearer <id>".
  await prisma.authSession.create({ data: { token: id, userId: id, expiresAt: new Date(Date.now() + 86_400_000) } });
  return id;
}

const startBody = (focusMinutes = 25) => ({ variant: "classic", focusMinutes, clientSessionId: randomUUID() });

/** Pretend the session started `minutes` ago, so /complete passes the 80% rule. */
async function backdate(sessionId: string, minutes: number) {
  await prisma.session.update({
    where: { id: sessionId },
    data: { startedAt: new Date(Date.now() - minutes * 60_000) },
  });
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

test("the unchecked 'submit a finished session' endpoint is gone", { skip }, async () => {
  const u = await makeUser();
  const res = await api("POST", "/sessions", u, { ...startBody(240), taskStatus: "completed" });
  assert.equal(res.status, 404);
  assert.equal(await prisma.session.count(), 0);
});

test("starting a session abandons the one already running", { skip }, async () => {
  const u = await makeUser();
  const a = await api("POST", "/sessions/start", u, startBody());
  const b = await api("POST", "/sessions/start", u, startBody());
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);

  const states = Object.fromEntries(
    (await prisma.session.findMany({ select: { id: true, state: true } })).map((s) => [s.id, s.state])
  );
  assert.equal(states[a.body.sessionId], "abandoned");
  assert.equal(states[b.body.sessionId], "active");

  const late = await api("POST", `/sessions/${a.body.sessionId}/complete`, u, { taskStatus: "none" });
  assert.equal(late.body.error.code, "SESSION_NOT_ACTIVE");
});

test("a reused clientSessionId is a 409, not a 500", { skip }, async () => {
  const u = await makeUser();
  const body = startBody();
  const results = await Promise.all([1, 2, 3].map(() => api("POST", "/sessions/start", u, body)));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409]);
});

test("completion enforces 80% and only counts once under a race", { skip }, async () => {
  const u = await makeUser();
  const { body } = await api("POST", "/sessions/start", u, startBody(25));

  const early = await api("POST", `/sessions/${body.sessionId}/complete`, u, { taskStatus: "none" });
  assert.equal(early.body.error.code, "SESSION_TOO_SHORT");

  await backdate(body.sessionId, 21);
  const results = await Promise.all(
    [1, 2, 3].map(() => api("POST", `/sessions/${body.sessionId}/complete`, u, { taskStatus: "completed" }))
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400, 400]);

  const ok = results.find((r) => r.status === 200)!;
  assert.equal(ok.body.tree.stageProgress, 1);
  assert.equal(ok.body.tree.totalSessions, 1);
  assert.equal(ok.body.streak.currentStreak, 1);
});

test("the first session that grows a tree fixes its species", { skip }, async () => {
  const u = await makeUser();
  const bad = await api("POST", "/sessions/start", u, { ...startBody(), species: "cactus" });
  assert.equal(bad.status, 400);

  const first = await api("POST", "/sessions/start", u, { ...startBody(25), species: "pine" });
  await backdate(first.body.sessionId, 21);
  const a = await api("POST", `/sessions/${first.body.sessionId}/complete`, u, { taskStatus: "none" });
  assert.equal(a.body.tree.species, "pine");

  const second = await api("POST", "/sessions/start", u, { ...startBody(25), species: "palm" });
  await backdate(second.body.sessionId, 21);
  const b = await api("POST", `/sessions/${second.body.sessionId}/complete`, u, { taskStatus: "none" });
  assert.equal(b.body.tree.species, "pine", "a later session must not repaint the tree");

  const today = await api("GET", "/trees/today", u);
  assert.equal(today.body.species, "pine");
  const cal = await api("GET", "/trees/calendar", u);
  assert.equal(cal.body.trees[0].species, "pine");
});

test("someone else's session cannot be completed or abandoned", { skip }, async () => {
  const owner = await makeUser();
  const other = await makeUser();
  const { body } = await api("POST", "/sessions/start", owner, startBody());
  assert.equal((await api("POST", `/sessions/${body.sessionId}/abandon`, other)).status, 403);
  assert.equal((await api("POST", `/sessions/${body.sessionId}/abandon`, owner)).status, 200);
});

test("summary stats match the sessions table", { skip }, async () => {
  const u = await makeUser();
  for (const [minutes, status] of [[25, "completed"], [50, "none"], [15, "carried"]] as const) {
    const { body } = await api("POST", "/sessions/start", u, startBody(minutes));
    await backdate(body.sessionId, minutes);
    await api("POST", `/sessions/${body.sessionId}/complete`, u, { taskStatus: status });
  }
  await api("POST", "/sessions/start", u, startBody()); // active — must not count

  const { body } = await api("GET", "/stats/summary", u);
  assert.equal(body.totalMinutes, 90);
  assert.equal(body.sessions, 3);
  assert.equal(Math.round(body.taskCompletionRate * 1000), 333);

  const today = await api("GET", "/trees/today", u);
  // 90 focused minutes is 3.6 growth: a young tree. Ticking "done" adds a
  // bloom, never growth, so it can't buy the last stage.
  assert.equal(today.body.stageProgress, 1 + 2 + 0.6);
  assert.equal(today.body.stage, 3);
});

test("backfill takes plausible offline sessions and turns doubtful ones away", { skip }, async () => {
  const u = await makeUser();
  const now = Date.now();
  const item = (startMinAgo: number, lengthMin: number, focusMinutes = 25, extra: Record<string, unknown> = {}) => ({
    clientSessionId: randomUUID(), variant: "classic", focusMinutes, taskText: null, taskStatus: "none",
    startedAt: new Date(now - startMinAgo * 60_000).toISOString(),
    completedAt: new Date(now - (startMinAgo - lengthMin) * 60_000).toISOString(),
    ...extra,
  });
  const good = item(120, 25);
  const short = item(80, 10);                 // ran 10 of 25 minutes
  const overlap = item(110, 25);              // inside the good one
  const old = item(80 * 60, 25);              // 80 hours ago
  const future = item(10, 40);                // "ends" in the future
  const res = await api("POST", "/sessions/backfill", u, { sessions: [good, short, overlap, old, future] });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.accepted, [good.clientSessionId]);
  const reasons = Object.fromEntries(res.body.rejected.map((r: { clientSessionId: string; reason: string }) => [r.clientSessionId, r.reason]));
  assert.equal(reasons[short.clientSessionId], "TOO_SHORT");
  assert.equal(reasons[overlap.clientSessionId], "OVERLAP");
  assert.equal(reasons[old.clientSessionId], "TOO_OLD");
  assert.equal(reasons[future.clientSessionId], "IN_FUTURE");

  // retrying the same batch is harmless
  const again = await api("POST", "/sessions/backfill", u, { sessions: [good] });
  assert.deepEqual(again.body.accepted, []);
  const row = await prisma.session.findFirstOrThrow({ where: { clientSessionId: good.clientSessionId } });
  assert.equal(row.offline, true);
  assert.equal(row.stageProgress, 1);
});

test("another device can see the session running now", { skip }, async () => {
  const u = await makeUser();
  assert.equal((await api("GET", "/sessions/active", u)).body.session, null);
  const { body } = await api("POST", "/sessions/start", u, startBody(25));
  const active = await api("GET", "/sessions/active", u);
  assert.equal(active.body.session.id, body.sessionId);
  assert.equal(active.body.session.focusMinutes, 25);
});

test("the story save merges across devices and never loses a chapter", { skip }, async () => {
  const u = await makeUser();
  await api("PATCH", "/user/preferences", u, { story: { seen: ["prologue", "first-sprout"], tutorialDone: true, focusSinceRead: 0 } });
  const res = await api("PATCH", "/user/preferences", u, { story: { seen: ["prologue", "journal"], tutorialDone: false, focusSinceRead: 2 } });
  assert.deepEqual([...res.body.story.seen].sort(), ["first-sprout", "journal", "prologue"]);
  assert.equal(res.body.story.tutorialDone, true);
  const got = await api("GET", "/user/preferences", u);
  assert.equal(got.body.story.seen.length, 3);
});

test("the story pays leaves and leaves keepsakes, but only for days really grown", { skip }, async () => {
  const u = await makeUser();
  for (const n of [1, 2, 3]) {
    await prisma.dailyTree.create({ data: { userId: u, date: new Date(Date.UTC(2026, 3, n)), stage: 1, totalSessions: 1 } });
  }
  // "read" the crane chapter too: it needs 30 days, so it must not pay
  await prisma.user.update({ where: { id: u }, data: { preferences: { story: { seen: ["prologue", "journal", "crane"], tutorialDone: true, focusSinceRead: 0 } } } });
  const me = await api("GET", "/island/me", u);
  assert.equal(me.status, 200);
  assert.equal(me.body.leaves.earned, 3 * 3 + 5 + 8); // three sprouts + prologue + journal
  const chair = me.body.layout.items.find((i: { item: string }) => i.item === "chair");
  assert.ok(chair, "the journal's keepsake is waiting");
  assert.equal(chair.at, null);
  assert.ok(!me.body.layout.items.some((i: { item: string }) => i.item === "crane"));

  assert.equal((await api("POST", "/island/me/buy", u, { item: "chair" })).status, 409);
  assert.notEqual((await api("POST", "/island/me/sell", u, { uid: chair.uid })).status, 200);
});

test("weekly league: a fair race, a day tops out at 4, last week sets the league", { skip }, async () => {
  const { getLeague, mondayOf } = await import("../src/services/leagueService");
  const now = new Date();
  const mon = mondayOf(now);
  const a = await makeUser({ name: "Ada" });
  const b = await makeUser({ name: "Bo" });
  // this week: Ada grew 2 full days, Bo one long day (a day can't count past 4)
  await prisma.dailyTree.create({ data: { userId: a, date: mon, stage: 4, totalSessions: 4 } });
  await prisma.dailyTree.create({ data: { userId: a, date: new Date(mon.getTime() + 86400_000), stage: 4, totalSessions: 4 } });
  await prisma.dailyTree.create({ data: { userId: b, date: mon, stage: 4, totalSessions: 9 } });
  const league = await getLeague(a, now);
  assert.equal(league.league, "Seed"); // nothing last week
  const me = league.entries.find((e) => e.isCurrentUser)!;
  assert.equal(me.points, 8);
  const bo = league.entries.find((e) => e.userId === b);
  if (bo) assert.equal(bo.points, 4);
  assert.ok(league.entries.length <= 25);
  assert.ok(Date.parse(league.endsAt) > now.getTime());
});

test("live: counts keepers focusing right now", { skip }, async () => {
  const u = await makeUser();
  await api("POST", "/sessions/start", u, startBody(25));
  const res = await api("GET", "/stats/live", u);
  assert.equal(res.status, 200);
  assert.ok(res.body.focusing >= 1);
});

// ---------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------

test("concurrent joins never push a group past 5 members", { skip }, async () => {
  const admin = await makeUser();
  const { body: group } = await api("POST", "/groups", admin, { name: "Study" });
  const joiners = await Promise.all(Array.from({ length: 8 }, () => makeUser()));

  const results = await Promise.all(joiners.map((u) => api("POST", "/groups/join", u, { inviteCode: group.inviteCode })));
  assert.equal(results.filter((r) => r.status === 200).length, 4);
  assert.ok(results.filter((r) => r.status !== 200).every((r) => r.body.error.code === "GROUP_FULL"));

  const stored = await prisma.group.findUniqueOrThrow({ where: { id: group.id } });
  assert.equal(stored.memberCount, 5);
  assert.equal(await prisma.groupMember.count({ where: { groupId: group.id } }), 5);
});

test("a double join is ALREADY_MEMBER, not a 500", { skip }, async () => {
  const admin = await makeUser();
  const joiner = await makeUser();
  const { body: group } = await api("POST", "/groups", admin, { name: "Study" });
  const results = await Promise.all([1, 2].map(() => api("POST", "/groups/join", joiner, { inviteCode: group.inviteCode })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await prisma.group.findUniqueOrThrow({ where: { id: group.id } })).memberCount, 2);
});

test("an admin leaving hands the group on; the last member leaving deletes it", { skip }, async () => {
  const admin = await makeUser();
  const second = await makeUser();
  const third = await makeUser();
  const { body: group } = await api("POST", "/groups", admin, { name: "Study" });
  await api("POST", "/groups/join", second, { inviteCode: group.inviteCode });
  await api("POST", "/groups/join", third, { inviteCode: group.inviteCode });

  assert.equal((await api("DELETE", `/groups/${group.id}/members/${admin}`, admin)).status, 200);
  let stored = await prisma.group.findUniqueOrThrow({ where: { id: group.id } });
  assert.equal(stored.adminUserId, second);
  assert.equal(stored.memberCount, 2);

  // The new admin has admin powers.
  assert.equal((await api("DELETE", `/groups/${group.id}/members/${third}`, second)).status, 200);
  assert.equal((await api("DELETE", `/groups/${group.id}/members/${second}`, second)).status, 200);
  assert.equal(await prisma.group.count({ where: { id: group.id } }), 0);
});

test("group list, stats and member status", { skip }, async () => {
  const admin = await makeUser({ utcOffset: 330 });
  const member = await makeUser({ utcOffset: -300 });
  const { body: group } = await api("POST", "/groups", admin, { name: "Study" });
  await api("POST", "/groups/join", member, { inviteCode: group.inviteCode });

  // admin completes a session; member has one running; a stale one is not "focusing".
  const done = await api("POST", "/sessions/start", admin, startBody(25));
  await backdate(done.body.sessionId, 25);
  await api("POST", `/sessions/${done.body.sessionId}/complete`, admin, { taskStatus: "none" });
  await api("POST", "/sessions/start", member, startBody(25));

  const list = await api("GET", "/groups", admin);
  assert.equal(list.body.groups.length, 1);
  assert.equal(list.body.groups[0].activeMemberCount, 1);
  assert.equal(list.body.groups[0].isAdmin, true);

  const stats = await api("GET", `/groups/${group.id}/stats`, member);
  assert.deepEqual(stats.body, { totalMinutes: 25, treesCompleted: 0, sessions: 1, todayTreeCount: 1 });

  const status = await api("GET", `/groups/${group.id}/members/status`, admin);
  const byId = Object.fromEntries(status.body.members.map((m: Json) => [m.userId, m]));
  assert.equal(byId[admin].status, "afk");
  assert.equal(byId[admin].contribution, 25);
  assert.equal(byId[member].status, "focus_session");

  await prisma.session.updateMany({
    where: { userId: member, state: "active" },
    data: { expectedEndAt: new Date(Date.now() - 3 * 60 * 60_000) },
  });
  const stale = await api("GET", `/groups/${group.id}/members/status`, admin);
  assert.equal(stale.body.members.find((m: Json) => m.userId === member).status, "afk");

  const outsider = await makeUser();
  assert.equal((await api("GET", `/groups/${group.id}/stats`, outsider)).status, 403);
});

// ---------------------------------------------------------------------------
// Leaderboard
// ---------------------------------------------------------------------------

test("solo leaderboard ranks in SQL, hides private users, pages stably", { skip }, async () => {
  const trees = async (userId: string, count: number) => {
    for (let i = 0; i < count; i++) {
      await prisma.dailyTree.create({ data: { userId, date: new Date(Date.UTC(2026, 0, i + 1)), stage: 4 } });
    }
  };
  const alice = await makeUser({ name: "Alice" });
  const bob = await makeUser({ name: "Bob" });
  const cara = await makeUser({ name: "Cara" });
  const hidden = await makeUser({ name: "Hidden", isPrivate: true });
  await trees(alice, 2);
  await trees(bob, 3);
  await trees(cara, 2);
  await trees(hidden, 9);
  await prisma.streak.create({ data: { userId: cara, currentStreak: 4, longestStreak: 4, lastActiveDate: new Date() } });

  const page1 = await api("GET", "/leaderboard/solo?scope=global&page=1&limit=2", alice);
  assert.equal(page1.body.total, 3);
  assert.deepEqual(page1.body.entries.map((e: Json) => [e.rank, e.name, e.totalTrees]), [[1, "Bob", 3], [2, "Cara", 2]]);
  const page2 = await api("GET", "/leaderboard/solo?scope=global&page=2&limit=2", alice);
  assert.deepEqual(page2.body.entries.map((e: Json) => [e.rank, e.name, e.isCurrentUser]), [[3, "Alice", true]]);

  // Friends = people sharing a group, plus yourself even when private.
  const { body: group } = await api("POST", "/groups", hidden, { name: "Pair" });
  await api("POST", "/groups/join", bob, { inviteCode: group.inviteCode });
  const friends = await api("GET", "/leaderboard/solo?scope=friends", hidden);
  assert.deepEqual(friends.body.entries.map((e: Json) => e.name), ["Hidden", "Bob"]);
});

// ---------------------------------------------------------------------------
// Island building
// ---------------------------------------------------------------------------

async function grow(userId: string, days: [number, number][]) {
  // [stage, glow] per day, from 2026-01-01
  for (const [k, [stage, glowLevel]] of days.entries()) {
    await prisma.dailyTree.create({ data: { userId, date: new Date(Date.UTC(2026, 0, k + 1)), stage, glowLevel, totalSessions: 1 } });
  }
}

test("island: leaves come from trees, buying spends them, selling refunds half", { skip }, async () => {
  const me = await makeUser();
  await grow(me, [[4, 4], [4, 0], [2, 0]]); // 14 + 10 + 5 = 29 leaves
  const first = await api("GET", "/island/me", me);
  assert.equal(first.status, 200);
  assert.deepEqual(first.body.leaves, { earned: 29, spent: 0, balance: 29 });
  assert.deepEqual(first.body.layout.items.map((i: Json) => i.item).sort(), ["path", "path", "sign"]); // starter kit

  const bench = await api("POST", "/island/me/buy", me, { item: "bench" });
  assert.equal(bench.status, 201);
  assert.equal(bench.body.island.leaves.balance, 9);
  assert.equal(bench.body.island.layout.items.find((i: Json) => i.uid === bench.body.uid).at, null);

  const broke = await api("POST", "/island/me/buy", me, { item: "lantern" });
  assert.equal(broke.status, 402);
  assert.equal(broke.body.error.code, "NOT_ENOUGH_LEAVES");
  assert.equal((await api("POST", "/island/me/buy", me, { item: "castle" })).status, 400);

  const sold = await api("POST", "/island/me/sell", me, { uid: bench.body.uid });
  assert.equal(sold.body.leaves.balance, 19); // 20 back at half: 10
});

test("island: purchases racing each other never overspend", { skip }, async () => {
  const me = await makeUser();
  await grow(me, [[4, 0], [4, 0]]); // 20 leaves: exactly one bench
  await api("GET", "/island/me", me);
  const tries = await Promise.all([1, 2, 3, 4].map(() => api("POST", "/island/me/buy", me, { item: "bench" })));
  assert.equal(tries.filter(t => t.status === 201).length, 1);
  const after = await api("GET", "/island/me", me);
  assert.equal(after.body.leaves.balance, 0);
  assert.equal(after.body.layout.items.filter((i: Json) => i.item === "bench").length, 1);
});

test("island: saving a layout places items and moves trees, within the rules", { skip }, async () => {
  const me = await makeUser();
  await grow(me, [[4, 0], [4, 0], [3, 0]]);
  const { body: bought } = await api("POST", "/island/me/buy", me, { item: "bench" });
  const layout = bought.island.layout;
  const placed = { ...layout, trees: { "2026-01-01": [3, 3] }, items: layout.items.map((i: Json) => (i.uid === bought.uid ? { ...i, at: [4, 1] } : i)) };
  const saved = await api("PUT", "/island/me/layout", me, { layout: placed });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.layout.trees, { "2026-01-01": [3, 3] });
  assert.ok(saved.body.score.decor > 0);

  const forged = { ...placed, items: [...placed.items, { uid: "free-gate", item: "gate", at: [6, 6] }] };
  assert.equal((await api("PUT", "/island/me/layout", me, { layout: forged })).body.error.code, "INVALID_LAYOUT");
  const stacked = { ...placed, trees: { "2026-01-01": [4, 1] } };
  assert.equal((await api("PUT", "/island/me/layout", me, { layout: stacked })).status, 400);
  const notMine = { ...placed, trees: { "2025-05-05": [7, 7] } };
  assert.equal((await api("PUT", "/island/me/layout", me, { layout: notMine })).status, 400);
});

test("island: expanding costs leaves and can't be forged by saving", { skip }, async () => {
  const me = await makeUser();
  await grow(me, [[4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [4, 4]]); // 112 leaves
  const first = await api("POST", "/island/me/expand", me);
  assert.equal(first.status, 200);
  assert.equal(first.body.layout.expand, 1);
  assert.equal(first.body.leaves.balance, 72);
  const second = await api("POST", "/island/me/expand", me); // 70 more
  assert.equal(second.body.leaves.balance, 2);
  assert.equal((await api("POST", "/island/me/expand", me)).body.error.code, "NOT_ENOUGH_LEAVES");
  const forged = await api("PUT", "/island/me/layout", me, { layout: { ...second.body.layout, expand: 8 } });
  assert.equal(forged.body.error.code, "INVALID_LAYOUT");
  const kept = await api("PUT", "/island/me/layout", me, { layout: second.body.layout });
  assert.equal(kept.body.layout.expand, 2);
});

test("island: visits, weekly likes and the best-islands board", { skip }, async () => {
  const ann = await makeUser({ name: "Ann" });
  const ben = await makeUser({ name: "Ben" });
  const priv = await makeUser({ name: "Private", isPrivate: true });
  await grow(ann, [[4, 0]]);
  await grow(ben, [[4, 0], [4, 0], [4, 0]]);
  await api("GET", "/island/me", ann);
  await api("GET", "/island/me", ben);

  const visit = await api("GET", `/island/${ben}`, ann);
  assert.equal(visit.status, 200);
  assert.equal(visit.body.owner.name, "Ben");
  assert.equal(visit.body.trees.length, 3);
  assert.equal(visit.body.likedByMe, false);
  assert.equal((await api("GET", `/island/${priv}`, ann)).status, 404);

  // Ben scores higher, but Ann has a like: likes win this week
  const like = await api("PUT", `/island/${ann}/like`, ben);
  assert.deepEqual(like.body, { likesThisWeek: 1, likedByMe: true });
  await api("PUT", `/island/${ann}/like`, ben); // twice is still one
  assert.equal((await api("GET", `/island/${ann}`, ben)).body.likesThisWeek, 1);
  assert.equal((await api("PUT", `/island/${ann}/like`, ann)).status, 400); // not your own

  const board = await api("GET", "/island/board", ann);
  assert.deepEqual(board.body.entries.map((e: Json) => [e.name, e.likesThisWeek]), [["Ann", 1], ["Ben", 0]]);
  assert.equal(board.body.entries[0].isCurrentUser, true);

  await api("DELETE", `/island/${ann}/like`, ben);
  assert.equal((await api("GET", `/island/${ann}`, ben)).body.likesThisWeek, 0);
});

// ---------------------------------------------------------------------------
// Midnight job
// ---------------------------------------------------------------------------

test("midnight waits for a session that straddles midnight", { skip }, async () => {
  // An offset that puts the user's local clock at ~00:05 right now.
  const now = new Date();
  let offset = ((5 - (now.getUTCHours() * 60 + now.getUTCMinutes())) % 1440 + 1440) % 1440;
  if (offset > 840) offset -= 1440;

  const u = await makeUser({ utcOffset: offset, createdAt: new Date(now.getTime() - 3 * 86_400_000) });
  const localToday = new Date(new Date(now.getTime() + offset * 60_000).toISOString().slice(0, 10));
  const day = (n: number) => new Date(localToday.getTime() + n * 86_400_000);

  // A 4-day streak through the day before yesterday, already finalised.
  for (const n of [-3, -2]) {
    await prisma.dailyTree.create({ data: { userId: u, date: day(n), stage: 1, totalSessions: 1, finalisedAt: now } });
  }
  await prisma.streak.create({ data: { userId: u, currentStreak: 4, longestStreak: 4, lastActiveDate: day(-2) } });

  // Started at 23:50 yesterday (local), still running.
  const session = await prisma.session.create({
    data: {
      userId: u, variant: "classic", focusMinutes: 25, stageProgress: 0, clientSessionId: randomUUID(),
      state: "active", createdAt: new Date(now.getTime() - 15 * 60_000),
      startedAt: new Date(now.getTime() - 15 * 60_000), expectedEndAt: new Date(now.getTime() + 10 * 60_000),
    },
  });

  await runMidnightReset();
  const yesterday = await prisma.dailyTree.findUnique({ where: { userId_date: { userId: u, date: day(-1) } } });
  assert.equal(yesterday?.finalisedAt ?? null, null, "yesterday must stay open");
  assert.equal((await prisma.streak.findUniqueOrThrow({ where: { userId: u } })).currentStreak, 4);

  // The session finishes after midnight and counts for yesterday.
  await backdate(session.id, 25);
  const done = await api("POST", `/sessions/${session.id}/complete`, u, { taskStatus: "none" });
  assert.equal(done.status, 200);
  assert.equal(done.body.streak.currentStreak, 5);

  // The next run finalises yesterday without disturbing the streak.
  await runMidnightReset({ forceAllUsers: true });
  const finalised = await prisma.dailyTree.findUniqueOrThrow({ where: { userId_date: { userId: u, date: day(-1) } } });
  assert.notEqual(finalised.finalisedAt, null);
  assert.equal(finalised.isBare, false);
  assert.equal((await prisma.streak.findUniqueOrThrow({ where: { userId: u } })).currentStreak, 5);
});

test("a missed day spends a banked rest day instead of breaking the streak", { skip }, async () => {
  const { resetStreak, upsertStreak } = await import("../src/services/streakService");
  const u = await makeUser();
  const day = (n: number) => new Date(Date.UTC(2026, 5, 10 + n));
  await prisma.streak.create({ data: { userId: u, currentStreak: 6, longestStreak: 6, lastActiveDate: day(0), restDays: 1 } });

  // day 1 is missed: the rest day covers it
  assert.equal(await resetStreak(u, day(1)), "rested");
  let row = await prisma.streak.findUniqueOrThrow({ where: { userId: u } });
  assert.equal(row.currentStreak, 6);
  assert.equal(row.restDays, 0);

  // day 2 continues it, and reaching 7 banks a new rest day
  const after = await upsertStreak(u, day(2));
  assert.equal(after.currentStreak, 7);
  assert.equal(after.restDays, 1);

  // two missed days in a row with one rest day: the second one breaks it
  assert.equal(await resetStreak(u, day(3)), "rested");
  assert.equal(await resetStreak(u, day(4)), "reset");
  row = await prisma.streak.findUniqueOrThrow({ where: { userId: u } });
  assert.equal(row.currentStreak, 0);
  assert.equal(row.longestStreak, 7);
});

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

test("avatars: uploaded into Postgres, served publicly, and only your own can be set", { skip }, async () => {
  const u = await makeUser();
  const other = await makeUser();
  const png = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000", "hex");
  const form = new FormData();
  form.append("avatar", new Blob([png], { type: "image/png" }), "me.png");
  const up = await fetch(`${base}/api/v1/auth/avatar`, { method: "POST", headers: { authorization: `Bearer ${u}` }, body: form });
  assert.equal(up.status, 200);
  const url: string = (await up.json()).data.avatar_url;
  assert.match(url, new RegExp(`^/api/v1/auth/avatar/${u}\\?v=\\d+$`));
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: u } })).avatarUrl, url);

  const got = await fetch(base + url);
  assert.equal(got.status, 200);
  assert.equal(got.headers.get("content-type"), "image/png");
  assert.match(got.headers.get("content-security-policy") ?? "", /sandbox/);
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), png);
  assert.equal((await fetch(`${base}/api/v1/auth/avatar/${other}`)).status, 404);

  const evil = await api("PATCH", "/auth/profile", u, { avatarUrl: "https://evil.example/pixel.gif" });
  assert.equal(evil.status, 400);
  assert.equal(evil.body.error.code, "VALIDATION_ERROR");
  assert.equal((await api("PATCH", "/auth/profile", other, { avatarUrl: url })).status, 400); // not theirs
  assert.equal((await api("PATCH", "/auth/profile", u, { avatarUrl: url })).status, 200);
  assert.equal((await api("PATCH", "/auth/profile", u, { avatarUrl: null })).status, 200);
  assert.equal(await prisma.avatar.count({ where: { userId: u } }), 0);
});

// ---------------------------------------------------------------------------
// Sign-in (Better Auth): real signups, cookies, logout, races
// ---------------------------------------------------------------------------

const signupBody = (email: string) => ({ email, password: "correct-horse-1", name: "Keeper", timeZone: "Asia/Kolkata", over13: true });

async function raw(method: string, path: string, opts: { cookie?: string; body?: unknown } = {}) {
  const res = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: { ...(opts.cookie ? { cookie: opts.cookie } : {}), ...(opts.body !== undefined ? { "content-type": "application/json" } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  const cookies = res.headers.getSetCookie();
  return { status: res.status, body: text ? JSON.parse(text) : {}, cookies, cookie: cookies.find((c) => /session_token=[^;]+/.test(c))?.split(";")[0] };
}

test("sign-in: signup, cookie session, refresh, logout ends it, login again", { skip }, async () => {
  const up = await raw("POST", "/auth/signup", { body: signupBody("Mio.Keeper@Example.com") });
  assert.equal(up.status, 201);
  assert.equal(up.body.user.email, "mio.keeper@example.com");
  assert.equal(up.body.user.utcOffset, 330);
  assert.ok(up.cookie, "signup sets the session cookie");
  assert.ok(up.cookies.some((c) => /HttpOnly/i.test(c) && /SameSite=Lax/i.test(c)));
  const row = await prisma.user.findUniqueOrThrow({ where: { id: up.body.user.id } });
  assert.equal(row.isPrivate, true);
  assert.equal(row.timeZone, "Asia/Kolkata");
  const account = await prisma.authAccount.findFirstOrThrow({ where: { userId: row.id } });
  assert.ok(account.password && !account.password.includes("correct-horse-1"), "only a hash is stored");

  assert.equal((await raw("GET", "/auth/me", { cookie: up.cookie })).status, 200);
  assert.equal((await raw("POST", "/auth/refresh", { cookie: up.cookie })).status, 200);
  assert.equal((await raw("POST", "/auth/logout", { cookie: up.cookie })).status, 200);
  assert.equal((await raw("GET", "/auth/me", { cookie: up.cookie })).status, 401, "a logged-out cookie is dead");
  assert.equal((await raw("POST", "/auth/refresh", { cookie: up.cookie })).status, 401);

  const wrong = await raw("POST", "/auth/login", { body: { email: "mio.keeper@example.com", password: "not-the-password" } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.error.code, "INVALID_CREDENTIALS");
  const back = await raw("POST", "/auth/login", { body: { email: "MIO.KEEPER@example.com", password: "correct-horse-1" } });
  assert.equal(back.status, 200);
  assert.equal(back.body.user.id, row.id);
  assert.equal((await raw("GET", "/auth/me", { cookie: back.cookie })).status, 200);

  const again = await raw("POST", "/auth/signup", { body: signupBody("mio.keeper@example.com") });
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, "EMAIL_TAKEN");
});

test("sign-in: many signups at once — distinct emails all succeed, one email wins once", { skip }, async () => {
  const distinct = await Promise.all(Array.from({ length: 6 }, (_, i) => raw("POST", "/auth/signup", { body: signupBody(`rush${i}@example.com`) })));
  assert.deepEqual(distinct.map((r) => r.status), [201, 201, 201, 201, 201, 201]);
  assert.equal(new Set(distinct.map((r) => r.body.user.id)).size, 6);

  const same = await Promise.all(Array.from({ length: 5 }, () => raw("POST", "/auth/signup", { body: signupBody("race@example.com") })));
  const statuses = same.map((r) => r.status).sort();
  assert.deepEqual(statuses, [201, 409, 409, 409, 409]);
  // exactly one account, with its password row: no half-made user is left behind
  const users = await prisma.user.findMany({ where: { email: "race@example.com" }, include: { authAccounts: true } });
  assert.equal(users.length, 1);
  assert.equal(users[0].authAccounts.length, 1);
});

// ---------------------------------------------------------------------------
// Time zones, your data, crash reports
// ---------------------------------------------------------------------------

test("time zones: daylight saving follows freely, a move waits 20 hours", { skip }, async () => {
  const { offsetOf } = await import("../src/lib/timezone");
  const u = await makeUser({ utcOffset: 0 });

  const first = await api("PATCH", "/auth/profile", u, { timeZone: "Asia/Kolkata" });
  assert.equal(first.status, 200);
  let row = await prisma.user.findUniqueOrThrow({ where: { id: u } });
  assert.equal(row.timeZone, "Asia/Kolkata");
  assert.equal(row.utcOffset, 330);

  // a second move inside 20 hours is ignored, zone and offset both
  await api("PATCH", "/auth/profile", u, { timeZone: "America/New_York" });
  row = await prisma.user.findUniqueOrThrow({ where: { id: u } });
  assert.equal(row.timeZone, "Asia/Kolkata");
  assert.equal(row.utcOffset, 330);
  // ...and asking again cannot sneak it through as "the same zone"
  await api("PATCH", "/auth/profile", u, { timeZone: "America/New_York" });
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: u } })).utcOffset, 330);

  // a raw offset is held to the same wait
  await api("PATCH", "/auth/profile", u, { utcOffset: 60 });
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: u } })).utcOffset, 330);

  // the same zone again is always fine; an unknown zone is refused
  assert.equal((await api("PATCH", "/auth/profile", u, { timeZone: "Asia/Kolkata" })).status, 200);
  assert.equal((await api("PATCH", "/auth/profile", u, { timeZone: "Mars/Olympus" })).status, 400);

  // after the wait, the move goes through
  await prisma.user.update({ where: { id: u }, data: { offsetChangedAt: new Date(Date.now() - 21 * 3600_000) } });
  await api("PATCH", "/auth/profile", u, { timeZone: "America/New_York" });
  row = await prisma.user.findUniqueOrThrow({ where: { id: u } });
  assert.equal(row.timeZone, "America/New_York");
  assert.equal(row.utcOffset, offsetOf("America/New_York"));
});

test("export hands back everything of yours and nobody else's", { skip }, async () => {
  const u = await makeUser({ name: "Keeper" });
  const other = await makeUser();
  await api("POST", "/sessions/start", u, startBody());
  await api("POST", "/sessions/start", other, startBody());

  assert.equal((await api("GET", "/auth/export")).status, 401);
  const res = await api("GET", "/auth/export", u);
  assert.equal(res.status, 200);
  assert.equal(res.body.user.id, u);
  assert.equal(res.body.user.name, "Keeper");
  assert.equal(res.body.sessions.length, 1);
  assert.ok(res.body.sessions.every((x: Json) => x.userId === u));
  assert.ok(res.body.exportedAt);
});

test("deleting an account removes its rows and hands its squad on", { skip }, async () => {
  const u = await makeUser();
  const friend = await makeUser();
  await api("POST", "/sessions/start", u, startBody());
  const { body: group } = await api("POST", "/groups", u, { name: "Grove" });
  const groupId = group.id;
  await api("POST", "/groups/join", friend, { inviteCode: group.inviteCode });

  assert.equal((await api("DELETE", "/auth/account", u, {})).status, 400); // must type DELETE
  assert.ok(await prisma.user.findUnique({ where: { id: u } }));

  const res = await api("DELETE", "/auth/account", u, { confirm: "DELETE" });
  assert.equal(res.status, 200);
  assert.equal(await prisma.user.findUnique({ where: { id: u } }), null);
  // signed out everywhere: its sessions went with it
  assert.equal(await prisma.authSession.count({ where: { userId: u } }), 0);
  assert.equal((await api("GET", "/auth/me", u)).status, 401);
  assert.equal(await prisma.session.count({ where: { userId: u } }), 0);
  const g = await prisma.group.findUniqueOrThrow({ where: { id: groupId } });
  assert.equal(g.adminUserId, friend);
  assert.equal(await prisma.groupMember.count({ where: { groupId } }), 1);
});

test("crash reports: anonymous, checked, and rate-limited", { skip }, async () => {
  const { allowReport } = await import("../src/routes/telemetry");
  const warn = console.warn;
  const logged: string[] = [];
  console.warn = (line: string) => void logged.push(line);
  try {
    const ok = await api("POST", "/telemetry/error", undefined, {
      message: "TypeError: x is undefined",
      url: "https://focusforest.app/forest?task=secret#t",
      kind: "error",
    });
    assert.equal(ok.status, 204);
    const line = JSON.parse(logged.at(-1)!);
    assert.equal(line.page, "/forest"); // the query and hash never reach the log
    assert.ok(!JSON.stringify(line).includes("secret"));
    assert.equal((await api("POST", "/telemetry/error", undefined, { message: "" })).status, 400);
  } finally {
    console.warn = warn;
  }
  const t = 1_000_000;
  for (let i = 0; i < 20; i++) assert.equal(allowReport("203.0.113.9", t), true);
  assert.equal(allowReport("203.0.113.9", t), false);
  assert.equal(allowReport("198.51.100.7", t), true); // others still get through
  assert.equal(allowReport("203.0.113.9", t + 11 * 60_000), true); // and the window passes
});
