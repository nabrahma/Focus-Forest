import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';

/**
 * In-browser mock of the FocusForest API for dev mode. Mirrors the real
 * response contracts (see src/types) and persists its state in localStorage,
 * so starting and completing sessions really grows today's tree.
 */

const DB_KEY = 'ff-dev-db';
const pad = (n: number) => String(n).padStart(2, '0');
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => toDateStr(new Date());
const addDays = (s: string, n: number) => {
  const [y, m, d] = s.split('-').map(Number);
  return toDateStr(new Date(y, m - 1, d + n));
};
const localDateOf = (iso: string) => toDateStr(new Date(iso));
const round2 = (n: number) => Math.round(n * 100) / 100;

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

interface DB {
  authed: boolean;
  me: Json;
  today: Json;
  trees: Record<string, Json>;
  sessions: Json[];
  streak: { currentStreak: number; longestStreak: number; lastActiveDate: string | null };
  prefs: Json;
  groups: Json[];
  active: Json | null;
}

// ── Seed data ────────────────────────────────────────────────────────────────
const PEOPLE = [
  { userId: 'dev-me', name: 'Alex Rivera', avatarUrl: null, currentStreak: 12 },
  { userId: 'u2', name: 'Priya Sharma', avatarUrl: null, currentStreak: 42 },
  { userId: 'u3', name: 'Marcus Thorne', avatarUrl: null, currentStreak: 8 },
  { userId: 'u4', name: 'Elena Vance', avatarUrl: null, currentStreak: 27 },
];

function seed(): DB {
  let s = 7;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const today = todayStr();
  const trees: Record<string, Json> = {};
  for (let i = 170; i >= 1; i--) {
    const date = addDays(today, -i);
    const r = rnd();
    if (r < 0.13 && i > 12) {
      trees[date] = { date, stage: 0, glowLevel: 0, totalSessions: 0, sessionsWithTask: 0, isBare: true, finalisedAt: `${date}T23:59:00Z` };
      continue;
    }
    const stage = i < 8 ? 4 - (i % 3 === 0 ? 1 : 0) : Math.min(4, 1 + Math.floor(rnd() * 4));
    const totalSessions = stage + Math.floor(rnd() * 2);
    const sessionsWithTask = Math.floor(totalSessions * rnd());
    const glowLevel = Math.min(4, Math.floor((sessionsWithTask / totalSessions) * 4));
    trees[date] = { date, stage, glowLevel, totalSessions, sessionsWithTask, isBare: false, finalisedAt: `${date}T23:59:00Z` };
  }

  const TASKS = ['Finish Chapter 4 notes', 'Linear algebra problem set', 'Read OS paper', null, 'Draft lab report', 'Revise DBMS unit 3', null, 'Flashcards — organic chem'];
  const VARIANTS: [string, number][] = [['classic', 25], ['sprint', 15], ['deep_work', 50], ['classic', 25], ['flow', 90]];
  const sessions: Json[] = [];
  for (let i = 0; i < 40; i++) {
    const [variant, focusMinutes] = VARIANTS[i % VARIANTS.length];
    const taskText = TASKS[i % TASKS.length];
    const taskStatus = taskText ? (i % 3 === 0 ? 'carried' : 'completed') : 'none';
    const created = new Date(Date.now() - (i * 7 + 20) * 3600 * 1000);
    sessions.push({
      id: `seed-${i}`,
      variant,
      focusMinutes,
      taskText,
      taskStatus,
      stageProgress: round2((focusMinutes / 25) * (taskStatus === 'completed' ? 1.5 : 1)),
      state: i === 5 ? 'abandoned' : 'completed',
      createdAt: created.toISOString(),
    });
  }

  return {
    authed: false,
    me: {
      id: 'dev-me',
      email: 'dev@focusforest.local',
      name: 'Alex Rivera',
      avatarUrl: null,
      phone: null,
      authProvider: 'email',
      utcOffset: -new Date().getTimezoneOffset(),
      isPrivate: false,
      default_variant: 'classic',
      createdAt: new Date(Date.now() - 175 * 86400000).toISOString(),
    },
    today: { ...freshToday(), stage: 2, glowLevel: 2, stageProgress: 2.5, totalSessions: 2, sessionsWithTask: 1 },
    trees,
    sessions,
    streak: { currentStreak: 12, longestStreak: 19, lastActiveDate: addDays(today, -1) },
    prefs: { selectedVariant: 'classic', alwaysUseVariant: false, leafCount: 38, lastTaskText: '' },
    groups: [
      { id: 'g1', name: 'The Pine Nuts', inviteCode: 'PINE42', activeMemberCount: 3, adminUserId: 'dev-me', createdAt: '2026-05-01T00:00:00Z', members: PEOPLE },
      { id: 'g2', name: 'Late Night Library', inviteCode: 'LIB777', activeMemberCount: 1, adminUserId: 'u2', createdAt: '2026-06-11T00:00:00Z', members: PEOPLE.slice(0, 3) },
    ],
    active: null,
  };
}

function freshToday() {
  return { date: todayStr(), stage: 0, glowLevel: 0, stageProgress: 0, totalSessions: 0, sessionsWithTask: 0, isBare: false, finalisedAt: null };
}

// ── Persistence ──────────────────────────────────────────────────────────────
let db: DB | null = null;

function load(): DB {
  if (db) return db;
  try {
    const raw = localStorage.getItem(DB_KEY);
    db = raw ? (JSON.parse(raw) as DB) : seed();
  } catch {
    db = seed();
  }
  // A new day: yesterday's tree is finalised and today starts from a seed.
  const today = todayStr();
  if (db.today.date !== today) {
    const prev = db.today;
    db.trees[prev.date] = { ...prev, isBare: prev.totalSessions === 0, finalisedAt: new Date().toISOString() };
    delete db.trees[prev.date].stageProgress;
    db.today = freshToday();
  }
  return db;
}

function save() {
  try {
    if (db) localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    /* quota — state lives in memory for this tab */
  }
}

export function resetDevDb() {
  const authed = load().authed;
  db = seed();
  db.authed = authed;
  save();
}

export function setDevAuthed(on: boolean) {
  load().authed = on;
  save();
}

// ── Routing ──────────────────────────────────────────────────────────────────
type Result = { status: number; data: Json };
const ok = (data: Json, status = 200): Result => ({ status, data });
const fail = (status: number, code: string, message: string): Result => ({ status, data: { error: { code, message } } });

function weekDays(d: DB, monday: string) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const t = date === d.today.date ? d.today : d.trees[date];
    return t ? { ...t } : { date, stage: 0, glowLevel: 0, totalSessions: 0, sessionsWithTask: 0, isBare: false, finalisedAt: null };
  });
}

function mondayOfWeekId(weekId: string) {
  const m = weekId.match(/^(\d{4})-W(\d{2})$/);
  if (!m) return null;
  const year = +m[1];
  const week = +m[2];
  const jan4 = new Date(year, 0, 4);
  const dow = jan4.getDay() || 7;
  return toDateStr(new Date(year, 0, 4 - (dow - 1) + (week - 1) * 7));
}

function groupSummary(g: Json) {
  return {
    id: g.id,
    name: g.name,
    inviteCode: g.inviteCode,
    memberCount: g.members.length,
    activeMemberCount: g.activeMemberCount,
    isAdmin: g.adminUserId === 'dev-me',
    createdAt: g.createdAt,
  };
}

function route(method: string, path: string, q: Record<string, string>, body: Json): Result {
  const d = load();
  const is = (m: string, re: RegExp) => method === m && re.test(path);
  const match = (re: RegExp) => path.match(re) ?? [];

  // Auth
  if (is('POST', /^\/auth\/(login|signup)$/)) {
    if (body?.password === 'wrongpass') return fail(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
    d.authed = true;
    if (path.endsWith('signup') && body?.name) d.me.name = body.name;
    return ok({ user: d.me }, path.endsWith('signup') ? 201 : 200);
  }
  if (is('POST', /^\/auth\/logout$/)) {
    d.authed = false;
    return ok({ message: 'Logged out' });
  }
  if (is('POST', /^\/auth\/refresh$/)) return d.authed ? ok({ user: d.me }) : fail(401, 'UNAUTHORIZED', 'No refresh token.');
  if (!d.authed) return fail(401, 'UNAUTHORIZED', 'Authentication required.');

  if (is('GET', /^\/auth\/me$/)) return ok(d.me);
  if (is('PATCH', /^\/auth\/profile$/)) {
    Object.assign(d.me, body);
    return ok(d.me);
  }
  if (is('POST', /^\/auth\/avatar$/)) {
    const file = body instanceof FormData ? body.get('avatar') : null;
    d.me.avatarUrl = file instanceof Blob ? URL.createObjectURL(file) : null;
    return ok({ status: 'ok', data: { avatar_url: d.me.avatarUrl } });
  }

  // Preferences
  if (is('GET', /^\/user\/preferences$/)) return ok(d.prefs);
  if (is('PATCH', /^\/user\/preferences$/)) {
    Object.assign(d.prefs, body);
    return ok({ ok: true });
  }

  // Trees
  if (is('GET', /^\/trees\/today$/)) return ok(d.today);
  if (is('GET', /^\/trees\/calendar$/)) {
    let list = [...Object.values(d.trees), d.today];
    if (q.month && q.year) list = list.filter(t => t.date.startsWith(`${q.year}-${pad(+q.month)}`));
    else if (q.year) list = list.filter(t => t.date.startsWith(`${q.year}-`));
    return ok({ trees: list.sort((a, b) => (a.date < b.date ? -1 : 1)) });
  }
  if (is('GET', /^\/trees\/week\/[^/]+$/)) {
    const weekId = match(/^\/trees\/week\/(.+)$/)[1];
    const monday = mondayOfWeekId(weekId);
    if (!monday) return fail(400, 'VALIDATION_ERROR', 'Invalid week id.');
    const days = weekDays(d, monday);
    return ok({ weekId, startDate: monday, endDate: addDays(monday, 6), complete: days.every(x => x.totalSessions > 0), days });
  }

  // Sessions
  if (is('GET', /^\/sessions$/)) {
    let list = d.sessions;
    if (q.startDate) list = list.filter(s => localDateOf(s.createdAt) >= q.startDate);
    if (q.endDate) list = list.filter(s => localDateOf(s.createdAt) <= q.endDate);
    const limit = +(q.limit || 50);
    const offset = +(q.offset || 0);
    return ok({ sessions: list.slice(offset, offset + limit), total: list.length });
  }
  if (is('POST', /^\/sessions\/start$/)) {
    d.active = { id: `dev-${Date.now()}`, ...body, startedAt: Date.now() };
    return ok({ sessionId: d.active.id, expectedEndAt: new Date(Date.now() + body.focusMinutes * 60000).toISOString() }, 201);
  }
  if (is('POST', /^\/sessions\/[^/]+\/complete$/)) {
    const id = match(/^\/sessions\/([^/]+)\/complete$/)[1];
    if (d.active && d.active.id !== id) return fail(409, 'SESSION_NOT_ACTIVE', 'That session is not active.');
    const mins = d.active?.focusMinutes ?? 25;
    const status = body?.taskStatus ?? 'none';
    const delta = round2((mins / 25) * (status === 'completed' ? 1.5 : 1));
    const t = d.today;
    const before = t.stage;
    t.stageProgress = round2(t.stageProgress + delta);
    t.stage = Math.min(4, Math.floor(t.stageProgress));
    t.totalSessions += 1;
    if (status === 'completed') t.sessionsWithTask += 1;
    t.glowLevel = Math.min(4, Math.floor((t.sessionsWithTask / t.totalSessions) * 4));
    if (before < 4 && t.stage >= 4) d.prefs.leafCount += 1;
    d.sessions.unshift({
      id,
      variant: d.active?.variant ?? 'classic',
      focusMinutes: mins,
      taskText: d.active?.taskText ?? null,
      taskStatus: status,
      stageProgress: delta,
      state: 'completed',
      createdAt: new Date().toISOString(),
    });
    if (d.streak.lastActiveDate !== t.date) {
      d.streak.currentStreak = d.streak.lastActiveDate === addDays(t.date, -1) ? d.streak.currentStreak + 1 : 1;
      d.streak.longestStreak = Math.max(d.streak.longestStreak, d.streak.currentStreak);
      d.streak.lastActiveDate = t.date;
    }
    d.active = null;
    return ok({
      tree: { stage: t.stage, glowLevel: t.glowLevel, stageProgress: t.stageProgress, totalSessions: t.totalSessions, sessionsWithTask: t.sessionsWithTask },
      streak: { currentStreak: d.streak.currentStreak, longestStreak: d.streak.longestStreak },
    });
  }
  if (is('POST', /^\/sessions\/[^/]+\/abandon$/)) {
    if (d.active) {
      d.sessions.unshift({
        id: d.active.id,
        variant: d.active.variant,
        focusMinutes: d.active.focusMinutes,
        taskText: d.active.taskText ?? null,
        taskStatus: 'none',
        stageProgress: 0,
        state: 'abandoned',
        createdAt: new Date().toISOString(),
      });
    }
    d.active = null;
    return ok({ message: 'Session abandoned successfully.' });
  }

  // Stats
  if (is('GET', /^\/stats\/summary$/)) {
    const done = d.sessions.filter(s => s.state === 'completed');
    const withTask = done.filter(s => s.taskStatus !== 'none');
    return ok({
      totalMinutes: 4200 + done.reduce((n, s) => n + s.focusMinutes, 0),
      treesCompleted: d.prefs.leafCount,
      sessions: 142 + done.length,
      taskCompletionRate: withTask.length ? round2(withTask.filter(s => s.taskStatus === 'completed').length / withTask.length) : 0,
    });
  }
  if (is('GET', /^\/stats\/streak$/)) return ok(d.streak);
  if (is('GET', /^\/stats\/week$/)) {
    const t = todayStr();
    const dow = (new Date().getDay() + 6) % 7;
    const weekStart = addDays(t, -dow);
    const inWeek = d.sessions.filter(s => s.state === 'completed' && localDateOf(s.createdAt) >= weekStart);
    const tasksSet = inWeek.filter(s => s.taskStatus !== 'none').length;
    const tasksCompleted = inWeek.filter(s => s.taskStatus === 'completed').length;
    const days = weekDays(d, weekStart);
    return ok({
      weekId: '',
      weekStart,
      weekEnd: addDays(weekStart, 6),
      sessions: inWeek.length,
      focusMinutes: inWeek.reduce((n, s) => n + s.focusMinutes, 0),
      tasksSet,
      tasksCompleted,
      taskCompletionRate: inWeek.length ? round2(tasksCompleted / inWeek.length) : 0,
      daysActive: days.filter(x => x.totalSessions > 0).length,
    });
  }

  // Leaderboard
  if (is('GET', /^\/leaderboard\/solo$/)) {
    const names = ['Priya Sharma', 'Elena Vance', d.me.name, 'Jonas Berg', 'Marcus Thorne', 'Mei Tanaka', 'Omar Haddad', 'Sofia Rossi', "Liam O'Brien", 'Hana Kim', 'Diego Luna', 'Ava Chen'];
    const friends = new Set(['Priya Sharma', 'Elena Vance', d.me.name, 'Marcus Thorne']);
    let list = names.map((name, i) => ({
      userId: name === d.me.name ? 'dev-me' : `x${i}`,
      name,
      avatarUrl: name === d.me.name ? d.me.avatarUrl : null,
      totalTrees: name === d.me.name ? d.prefs.leafCount : 90 - i * 7,
      currentStreak: name === d.me.name ? d.streak.currentStreak : [42, 27, 12, 5, 8, 0, 14, 3, 21, 1, 9, 6][i],
      isCurrentUser: name === d.me.name,
    }));
    if (q.scope === 'friends') list = list.filter(u => friends.has(u.name));
    list.sort((a, b) => b.totalTrees - a.totalTrees);
    return ok({ scope: q.scope, total: list.length, page: 1, limit: 20, entries: list.map((e, i) => ({ rank: i + 1, ...e })) });
  }
  if (is('GET', /^\/leaderboard\/groups$/)) {
    const mine = new Set(d.groups.map(g => g.name));
    let list = (
      [['Deep Work Collective', 5, 212], ['The Pine Nuts', 4, 180], ['Late Night Library', 3, 96], ['Organic Chem Survivors', 5, 71], ['Morning Larks', 2, 40]] as [string, number, number][]
    ).map(([name, memberCount, totalTrees], i) => ({ groupId: `lg${i}`, name, memberCount, totalTrees, isMember: mine.has(name) }));
    if (q.scope === 'friends') list = list.filter(g => g.isMember);
    return ok({ scope: q.scope, total: list.length, page: 1, limit: 20, entries: list.map((e, i) => ({ rank: i + 1, ...e })) });
  }

  // Groups
  if (is('GET', /^\/groups$/)) return ok({ groups: d.groups.map(groupSummary) });
  if (is('POST', /^\/groups$/)) {
    const g = {
      id: `g${Date.now()}`,
      name: body.name,
      inviteCode: Math.random().toString(36).slice(2, 8).toUpperCase(),
      activeMemberCount: 0,
      adminUserId: 'dev-me',
      createdAt: new Date().toISOString(),
      members: [{ ...PEOPLE[0], name: d.me.name }],
    };
    d.groups.push(g);
    return ok(groupSummary(g), 201);
  }
  if (is('POST', /^\/groups\/join$/)) {
    const code = String(body?.inviteCode ?? '').toUpperCase();
    if (code === 'FULL55') return fail(403, 'GROUP_FULL', 'This group is full (maximum 5 members).');
    if (d.groups.some(g => g.inviteCode === code)) return fail(409, 'ALREADY_MEMBER', 'You are already a member of this group.');
    if (code.length !== 6) return fail(404, 'INVALID_INVITE_CODE', 'Invite code not found.');
    const g = { id: `g${Date.now()}`, name: 'Organic Chem Survivors', inviteCode: code, activeMemberCount: 1, adminUserId: 'u2', createdAt: new Date().toISOString(), members: PEOPLE.slice(0, 3) };
    d.groups.push(g);
    return ok({ id: g.id, name: g.name, memberCount: g.members.length });
  }

  const gm = path.match(/^\/groups\/([^/]+)(\/.*)?$/);
  if (gm) {
    const g = d.groups.find(x => x.id === gm[1]);
    if (!g) return fail(404, 'GROUP_NOT_FOUND', 'Group not found.');
    const sub = gm[2] ?? '';
    if (method === 'GET' && sub === '') {
      return ok({
        id: g.id,
        name: g.name,
        inviteCode: g.inviteCode,
        memberCount: g.members.length,
        adminUserId: g.adminUserId,
        members: g.members.map((m: Json) => ({ ...m, joinedAt: g.createdAt })),
        forestStats: { totalCompletedTrees: 60 * g.members.length },
        createdAt: g.createdAt,
      });
    }
    if (method === 'GET' && sub === '/stats') return ok({ totalMinutes: 4560 * g.members.length, treesCompleted: 60 * g.members.length, sessions: 153 * g.members.length, todayTreeCount: g.activeMemberCount });
    if (method === 'GET' && sub === '/members/status') {
      return ok({
        members: g.members.map((m: Json, i: number) => ({
          userId: m.userId,
          name: m.name,
          avatarUrl: null,
          status: i % 2 ? 'focus_session' : 'afk',
          personalStreak: m.currentStreak,
          contribution: 3200 - i * 610,
        })),
      });
    }
    if (method === 'GET' && sub === '/calendar') {
      const days = [];
      for (let i = 0; i < 90; i++) {
        const date = addDays(todayStr(), -i);
        const members = g.members
          .filter((_: Json, j: number) => (i + j) % 3 !== 0)
          .map((m: Json, j: number) => ({ userId: m.userId, name: m.name, avatarUrl: null, stage: 1 + ((i + j) % 4), glowLevel: (i * 3 + j) % 5, totalSessions: 1 + ((i + j) % 4), currentStreak: m.currentStreak }));
        if (members.length) days.push({ date, members });
      }
      return ok({ days });
    }
    if (method === 'DELETE' && sub === '') {
      d.groups = d.groups.filter(x => x.id !== g.id);
      return ok({ message: 'Group deleted.' });
    }
    const mm = sub.match(/^\/members\/([^/]+)$/);
    if (method === 'DELETE' && mm) {
      if (mm[1] === 'dev-me') d.groups = d.groups.filter(x => x.id !== g.id);
      else g.members = g.members.filter((m: Json) => m.userId !== mm[1]);
      return ok({ message: 'Member removed' });
    }
  }

  return fail(404, 'NOT_FOUND', `Dev mode has no mock for ${method} ${path}`);
}

/** Axios adapter that answers every request from the mock backend. */
export async function devAdapter(config: InternalAxiosRequestConfig): Promise<AxiosResponse> {
  await new Promise(r => setTimeout(r, 120 + Math.random() * 200));
  const method = (config.method ?? 'get').toUpperCase();
  const url = (config.url ?? '').replace(/^https?:\/\/[^/]+/, '').replace(/^\/api\/v1/, '');
  const [path, qs] = url.split('?');
  const params: Record<string, string> = { ...Object.fromEntries(new URLSearchParams(qs ?? '')) };
  Object.entries(config.params ?? {}).forEach(([k, v]) => v !== undefined && v !== null && (params[k] = String(v)));

  let body: Json = config.data;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      /* not JSON */
    }
  }

  const result = route(method, path, params, body);
  save();
  const response: AxiosResponse = {
    // Clone like a real network round-trip, so callers never share mock state.
    data: JSON.parse(JSON.stringify(result.data)),
    status: result.status,
    statusText: String(result.status),
    headers: new AxiosHeaders(),
    config,
    request: {},
  };
  if (result.status >= 400) {
    throw new AxiosError(result.data?.error?.message ?? 'Request failed', result.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST, config, {}, response);
  }
  return response;
}
