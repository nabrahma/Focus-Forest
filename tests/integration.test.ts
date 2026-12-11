/**
 * Integration tests — the real routers and services against a real PostgreSQL.
 *
 * Needs a DISPOSABLE database (every table is wiped):
 *   TEST_DATABASE_URL=postgresql://postgres:test@localhost:55432/ff npm run test:integration
 * e.g. with `docker run --rm -e POSTGRES_PASSWORD=test -e POSTGRES_DB=ff -p 55432:5432 postgres:16-alpine`
 * and `npx prisma migrate deploy` against it first.
 *
 * Supabase Auth is replaced by a tiny local server that treats the bearer token
 * as the user id, so no request leaves the machine.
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
  process.env.SUPABASE_ANON_KEY = "test-anon";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service";
}

type Json = Record<string, any>;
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

  // Fake Supabase Auth: GET /auth/v1/user with "Bearer <userId>".
  const supabaseUrl = await listen(
    http.createServer((req, res) => {
      const id = req.headers.authorization?.replace("Bearer ", "") ?? "";
      res.setHeader("content-type", "application/json");
      if (req.url?.startsWith("/auth/v1/user") && id) {
        res.end(JSON.stringify({ id, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() }));
      } else {
        res.statusCode = 401;
        res.end(JSON.stringify({ message: "invalid token" }));
      }
    })
  );
  process.env.SUPABASE_URL = supabaseUrl;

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
  app.use((_req: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }) =>
    res.status(404).json({ error: { code: "NOT_FOUND" } })
  );
  const base = await listen(http.createServer(app));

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
    `TRUNCATE "users", "sessions", "daily_trees", "streaks", "groups", "group_members" CASCADE`
  );
});

async function makeUser(overrides: Partial<{ name: string; utcOffset: number; isPrivate: boolean; createdAt: Date }> = {}) {
  const id = randomUUID();
  await prisma.user.create({
    data: { id, email: `${id}@test.dev`, name: overrides.name ?? `user-${id.slice(0, 4)}`, ...overrides },
  });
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
  assert.equal(ok.body.tree.stageProgress, 1.5);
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
  assert.equal(today.body.stageProgress, 1.5 + 2 + 0.6);
  assert.equal(today.body.stage, 4);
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

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

test("avatarUrl only accepts our own storage URLs", { skip }, async () => {
  const u = await makeUser();
  const bad = await api("PATCH", "/auth/profile", u, { avatarUrl: "https://evil.example/pixel.gif" });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, "VALIDATION_ERROR");

  const good = `${process.env.SUPABASE_URL}/storage/v1/object/public/avatars/${u}?t=1`;
  assert.equal((await api("PATCH", "/auth/profile", u, { avatarUrl: good })).status, 200);
  assert.equal((await api("PATCH", "/auth/profile", u, { avatarUrl: null })).status, 200);
});
