// Pure-logic tests — no database, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeStageProgress } from "../src/services/scoreEngine";
import { isLocalMidnight, CRON_INTERVAL_MINUTES } from "../src/jobs/midnightReset";
import { localDateKey } from "../src/services/treeService";
import { isoWeekId } from "../src/services/statsService";
import * as Island from "../src/shared/island";
import { poolConfig } from "../src/lib/poolConfig";

const progress = (focusMinutes: number, taskStatus: "completed" | "carried" | "none") =>
  computeStageProgress({ focusMinutes, taskStatus }).stageProgress;

test("growth pays for focused time only, never for a self-reported tick", () => {
  assert.equal(progress(25, "none"), 1);
  assert.equal(progress(25, "completed"), 1);
  assert.equal(progress(25, "carried"), 1);
  assert.equal(progress(15, "none"), 0.6);
  assert.equal(progress(50, "none"), 2);
  assert.equal(progress(90, "none"), 3.6);
});

test("sessions needed to complete a tree", () => {
  // A full tree is 100 focused minutes, whatever you report about the task.
  const table: [number, "none" | "completed", number][] = [
    [15, "none", 7], [15, "completed", 7],
    [25, "none", 4], [25, "completed", 4],
    [50, "none", 2], [50, "completed", 2],
    [90, "none", 2], [90, "completed", 2],
  ];
  for (const [mins, status, sessions] of table) {
    assert.equal(Math.ceil(4 / progress(mins, status)), sessions, `${mins}m ${status}`);
  }
});

test("local midnight detection covers non-hour offsets", () => {
  // IST (+330): local midnight = 18:30 UTC — an hourly cron never matched it.
  assert.equal(isLocalMidnight(new Date("2026-09-22T18:30:00Z"), 330), true);
  assert.equal(isLocalMidnight(new Date("2026-09-22T18:40:00Z"), 330), true);
  assert.equal(isLocalMidnight(new Date("2026-09-22T18:45:00Z"), 330), false);
  assert.equal(isLocalMidnight(new Date("2026-09-22T18:00:00Z"), 330), false);
  assert.equal(isLocalMidnight(new Date("2026-09-22T00:00:00Z"), 0), true);
  assert.equal(isLocalMidnight(new Date("2026-09-22T05:00:00Z"), -300), true);
  assert.equal(isLocalMidnight(new Date("2026-09-22T00:00:00Z"), -300), false);
  assert.equal(isLocalMidnight(new Date("2026-09-22T18:15:00Z"), 345), true);
  assert.equal(isLocalMidnight(new Date("2026-09-22T11:15:00Z"), 765), true);
});

test("every timezone gets exactly one midnight per day", () => {
  for (const offset of [-720, -300, -210, 0, 330, 345, 540, 720, 765, 840]) {
    let hits = 0;
    for (let m = 0; m < 1440; m += CRON_INTERVAL_MINUTES) {
      if (isLocalMidnight(new Date(Date.UTC(2026, 8, 22, Math.floor(m / 60), m % 60)), offset)) hits++;
    }
    assert.equal(hits, 1, `offset ${offset}`);
  }
});

test("daily tree date key uses the user's local day", () => {
  const key = (iso: string, offset: number) => localDateKey(new Date(iso), offset).toISOString().slice(0, 10);
  assert.equal(key("2026-09-22T18:20:00Z", 330), "2026-09-22"); // 23:50 IST
  assert.equal(key("2026-09-22T18:40:00Z", 330), "2026-09-23"); // 00:10 IST
  assert.equal(key("2026-09-23T02:00:00Z", -300), "2026-09-22"); // 21:00 UTC-5
});

test("ISO week ids", () => {
  assert.equal(isoWeekId(new Date("2026-01-01T00:00:00Z")), "2026-W01");
  assert.equal(isoWeekId(new Date("2027-01-01T00:00:00Z")), "2026-W53");
  assert.equal(isoWeekId(new Date("2026-09-21T00:00:00Z")), "2026-W39");
});

test("island: leaves per day climb smoothly", () => {
  // any day with focus pays something; each stage pays a little more
  assert.deepEqual([0, 1, 2, 3, 4].map(s => Island.leavesForDay(s, 0)), [1, 3, 5, 7, 10]);
  assert.equal(Island.leavesForDay(2.7, 3), 8); // blooms add one each, at any stage
  assert.equal(Island.leavesForDay(4, 4), 14);
  assert.equal(Island.leavesForDay(9, 9), 14); // clamped
});

test("story: chapters pay only for days really grown", async () => {
  const Story = await import("../src/shared/story");
  const seen = ["prologue", "journal", "crane", "stillpoint"];
  // 10 days grown: the crane (30) and the Stillpoint (365) aren't unlocked, so they don't pay
  assert.deepEqual(Story.honestChapters(seen, 10), ["prologue", "journal"]);
  assert.equal(Story.storyLeaves(seen, 10), 5 + 8);
  assert.deepEqual(Story.storyKeepsakes(seen, 10), ["chair"]);
  assert.deepEqual(Story.storyKeepsakes(seen, 365), ["chair", "crane", "sapling"]);
});

test("island: layouts must match what you own", () => {
  const owned: Island.PlacedItem[] = [
    { uid: "a", item: "lantern", at: [1, 2] },
    { uid: "b", item: "path", at: null },
  ];
  const trees = new Set(["2026-12-01"]);
  const ok: Island.IslandLayout = { v: 1, trees: { "2026-12-01": [3, 0] }, items: [{ ...owned[0], at: [2, 2] }, { ...owned[1], at: [0, 1] }] };
  assert.equal(Island.layoutProblem(ok, owned, trees), null);
  // can't conjure items by saving
  assert.match(Island.layoutProblem({ ...ok, items: [...ok.items, { uid: "c", item: "gate", at: [5, 5] }] }, owned, trees)!, /match/);
  assert.match(Island.layoutProblem({ ...ok, items: [{ ...owned[0], item: "gate" }, owned[1]] }, owned, trees)!, /match/);
  // one thing per tile, never on the cabin, only your own days
  assert.match(Island.layoutProblem({ ...ok, trees: { "2026-12-01": [2, 2] } }, owned, trees)!, /Two things/);
  assert.match(Island.layoutProblem({ ...ok, trees: { "2026-12-01": [0, 0] } }, owned, trees)!, /Two things/);
  assert.match(Island.layoutProblem({ ...ok, trees: { "2026-11-30": [4, 4] } }, owned, trees)!, /No tree/);
  assert.match(Island.layoutProblem({ ...ok, trees: { "2026-12-01": [99, 0] } }, owned, trees)!, /reach/);
});

test("island: score counts trees, variety and what is placed", () => {
  const layout: Island.IslandLayout = {
    v: 1,
    trees: {},
    items: [
      { uid: "a", item: "lantern", at: [1, 2] },
      { uid: "b", item: "lantern", at: [2, 2] },
      { uid: "c", item: "gate", at: null }, // in storage: doesn't count
    ],
  };
  const s = Island.islandScore([{ species: "oak" }, { species: "oak" }, { species: "pine" }], layout);
  assert.deepEqual(s, { trees: 6, variety: 50, decor: 60, kinds: 15, total: 131 });
});

test("island: starter kit keeps what older islands had", () => {
  const kinds = (g: number, b: number) => Island.starterItems(g, b).map(i => i.item).sort().join(",");
  assert.equal(kinds(0, 0), "path,path,sign");
  assert.equal(Island.starterItems(30, 9).filter(i => i.item === "lantern").length, 2);
  assert.equal(Island.starterItems(30, 9).filter(i => i.item === "gate").length, 1);
  // starter positions never collide
  const tiles = Island.starterItems(30, 9).map(i => i.at!.join(","));
  assert.equal(new Set(tiles).size, tiles.length);
});

test("island: species derivation matches the client", () => {
  assert.equal(Island.treeSpecies("2026-01-01", "palm", "u1"), "palm");
  assert.equal(Island.treeSpecies("2026-01-01", "nonsense", "u1"), Island.derivedSpecies("2026-01-01", Island.hashStr("u1")));
  assert.equal(Island.weekId(new Date("2026-12-12T10:00:00Z")), isoWeekId(new Date("2026-12-12T10:00:00Z")));
});

test("island: size only changes by expanding", () => {
  assert.deepEqual([0, 1, 2].map(Island.expandCost), [40, 70, 100]);
  const l: Island.IslandLayout = { v: 1, trees: {}, items: [], expand: 2 };
  assert.equal(Island.layoutProblem(l, [], new Set(), 2), null);
  assert.match(Island.layoutProblem({ ...l, expand: 5 }, [], new Set(), 2)!, /expanding/);
  assert.equal(Island.expansionsOf({ ...l, expand: 99 }), Island.MAX_EXPANSIONS);
});

test("database URL: Prisma-only parameters become pool settings, TLS is verified for remote hosts", () => {
  const neon = poolConfig("postgresql://u:p@ep-x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require&connection_limit=3&pool_timeout=20", "");
  assert.equal(neon.connectionString, "postgresql://u:p@ep-x-pooler.eu-central-1.aws.neon.tech/neondb");
  assert.equal(neon.max, 3);
  assert.equal(neon.connectionTimeoutMillis, 20_000);
  assert.equal(neon.enableChannelBinding, true);
  assert.deepEqual(neon.ssl, { rejectUnauthorized: true });

  // No sslmode on a remote host still means TLS, checked.
  assert.deepEqual(poolConfig("postgresql://u:p@db.example.com/x", "").ssl, { rejectUnauthorized: true });

  const local = poolConfig("postgresql://postgres:test@localhost:55432/ff", "");
  assert.equal(local.ssl, false);
  assert.equal(local.max, undefined);
  assert.equal(local.enableChannelBinding, undefined);
  assert.equal(local.connectionTimeoutMillis, 10_000);

  assert.equal(poolConfig("postgresql://u:p@db.example.com/x?sslmode=disable", "").ssl, false);
  assert.deepEqual(poolConfig("postgresql://u:p@db.example.com/x?sslmode=no-verify", "").ssl, { rejectUnauthorized: false });
  assert.deepEqual(poolConfig("postgresql://u:p@localhost/x?sslmode=require", "").ssl, { rejectUnauthorized: true });
  // A CA certificate (newlines escaped, as env vars often hold them) is checked against.
  assert.deepEqual(poolConfig("postgresql://u:p@db.example.com/x", "-----BEGIN-----\\nabc\\n-----END-----").ssl, { ca: "-----BEGIN-----\nabc\n-----END-----", rejectUnauthorized: true });
});
