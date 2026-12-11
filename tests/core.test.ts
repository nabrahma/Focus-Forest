// Pure-logic tests — no database, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeStageProgress } from "../src/services/scoreEngine";
import { isLocalMidnight, CRON_INTERVAL_MINUTES } from "../src/jobs/midnightReset";
import { localDateKey } from "../src/services/treeService";
import { isoWeekId } from "../src/services/statsService";

const progress = (focusMinutes: number, taskStatus: "completed" | "carried" | "none") =>
  computeStageProgress({ focusMinutes, taskStatus }).stageProgress;

test("score engine follows PRD 3.4", () => {
  assert.equal(progress(25, "none"), 1);
  assert.equal(progress(25, "completed"), 1.5);
  assert.equal(progress(25, "carried"), 1);
  assert.equal(progress(15, "none"), 0.6);
  assert.equal(progress(50, "none"), 2);
  assert.equal(progress(90, "none"), 3.6);
});

test("sessions needed to complete a tree", () => {
  // NOTE: the PRD 3.4 table claims 1 session for Flow/no-task, but its own
  // formula gives 90/25 = 3.6 points against a 4.0 threshold. The formula wins.
  const table: [number, "none" | "completed", number][] = [
    [15, "none", 7], [15, "completed", 5],
    [25, "none", 4], [25, "completed", 3],
    [50, "none", 2], [50, "completed", 2],
    [90, "none", 2], [90, "completed", 1],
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
