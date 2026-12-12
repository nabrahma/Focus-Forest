// Mio's pathfinding, on real generated islands. Pure logic: no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWorld, defaultLayout } from '../src/world/world.ts';
import { Walk } from '../src/world/walk.ts';
import { mulberry32 } from '../src/world/art.ts';

const iso = n => new Date(Date.UTC(2026, 0, 1) + n * 864e5).toISOString().slice(0, 10);
const days = n => Array.from({ length: n }, (_, k) => ({ date: iso(k), stage: k % 5, glow: k % 4, sessions: k % 9 ? 2 : 0, bare: k % 9 === 0 }));
const island = (n, items = null) => {
  const layout = defaultLayout({ grownDays: n, bestStreak: 17 });
  if (items) layout.items = items.map((it, k) => ({ uid: `t${k}`, item: it[0], at: [it[1], it[2]] }));
  return buildWorld(days(n), iso(n - 1), { grownDays: n, bestStreak: 17 }, 'test', layout);
};
const home = { x: 16, y: 18 };

/** What is under a point, worked out separately from the nav map. */
function bump(world, { x, y }) {
  const u = y + x / 2, v = y - x / 2;
  const kind = world.tiles.get(`${Math.floor(u / 16)},${Math.floor(v / 16)}`);
  if (!kind) return 'off the island';
  if (kind === 'water') return 'in the water';
  if (u > -2.5 && u < 18.5 && v > 0.5 && v < 17.5) return 'in the cabin';
  for (const p of world.plots) if (Math.hypot(x - ((p.i - p.j) * 16 + p.dx), (y - ((p.i + p.j) * 8 + 9 + p.dy)) * 2) < 3) return `in tree ${p.date}`;
  for (const p of world.props) {
    const du = u - (p.i * 16 + 8), dv = v - (p.j * 16 + 8);
    if (p.kind === 'fence' && Math.abs(p.seed ? du : dv) < 1 && Math.abs(p.seed ? dv : du) < 8) return 'through a fence';
    if (p.kind === 'well' && Math.abs(du) < 5.5 && Math.abs(dv) < 5.5) return 'in the well';
    if (p.kind === 'gate' && Math.abs(Math.abs(du) - 8.5) < 2.5 && Math.abs(dv) < 2.5) return 'in a gate pillar';
    if (p.kind === 'bench' && Math.abs(du) < 7.5 && Math.abs(dv) < 2.6) return 'through the bench';
  }
  return null;
}
function* steps(from, path) {
  let a = from;
  for (const b of path) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2));
    for (let k = 0; k <= n; k++) yield { x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n };
    a = b;
  }
}

for (const n of [1, 12, 143, 365]) {
  test(`hundreds of walks on a ${n}-day island never bump into anything`, () => {
    const world = island(n);
    const nav = new Walk(world);
    const rnd = mulberry32(n);
    assert.ok(nav.canStand(home), 'her spot by the cabin is free');
    let at = home;
    let trips = 0;
    let watered = 0;
    for (let k = 0; k < 300; k++) {
      const t = nav.trip(at, rnd);
      if (!t) continue;
      trips++;
      if (t.water) watered++;
      for (const p of steps(at, t.path)) assert.equal(bump(world, p), null);
      at = t.path.at(-1) ?? at;
    }
    assert.ok(trips > 250, `she keeps busy (${trips})`);
    if (n > 5) assert.ok(watered > 40, `and waters trees (${watered})`);
  });
}

const ring = (item, r) => {
  const out = [];
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r) out.push([item, i, j]);
  return out;
};

test('a moat keeps her in; one stone in it lets her out', () => {
  const far = { x: 0, y: 88 + 3 };
  const moat = ring('pond', 3);
  const free = w => new Walk(w).nearestFree(far);
  const closed = island(143, moat);
  assert.equal(new Walk(closed).route(home, free(closed)), null);
  const open = island(143, moat.map(m => (m[1] === 3 && m[2] === 0 ? ['path', 3, 0] : m)));
  const path = new Walk(open).route(home, free(open));
  assert.ok(path);
  for (const p of steps(home, path)) assert.equal(bump(open, p), null);
});

test('she walks through the gate opening', () => {
  // a pond wall along j = 3 whose only gap is the gate's tile
  const wall = Array.from({ length: 41 }, (_, k) => k - 20).filter(i => i !== 0).map(i => ['pond', i, 3]);
  const world = island(20, [...wall, ['gate', 0, 3]]);
  const nav = new Walk(world);
  const to = nav.nearestFree({ x: -64 - 8, y: 48 });
  const path = nav.route(home, nav.nearestFree({ x: (0 - 4) * 16, y: (0 + 4) * 8 + 8 }));
  assert.ok(path, `a way through exists (${JSON.stringify(to)})`);
  for (const p of steps(home, path)) assert.equal(bump(world, p), null);
});

test('something placed on her: she steps off it to dry land', () => {
  const world = island(60, [['pond', 2, 2]]);
  const nav = new Walk(world);
  const wet = { x: 0, y: 40 };
  assert.ok(!nav.canStand(wet));
  assert.equal(bump(world, nav.nearestFree(wet)), null);
});

test('thinking is quick, even on a year-old island', () => {
  const world = island(365);
  const t0 = performance.now();
  const nav = new Walk(world);
  const built = performance.now() - t0;
  const rnd = mulberry32(5);
  const times = [];
  for (let k = 0; k < 100; k++) {
    const t = performance.now();
    nav.trip(home, rnd);
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  console.log(`map ${built.toFixed(1)}ms, trip median ${times[50].toFixed(1)}ms, worst ${times[99].toFixed(1)}ms`);
  assert.ok(built < 500);
});
