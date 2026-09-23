import { computeStageProgress } from "./src/services/scoreEngine";
import { isLocalMidnight, CRON_INTERVAL_MINUTES } from "./src/jobs/midnightReset";
import { localDateKey } from "./src/services/treeService";

let fails = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  got=${JSON.stringify(actual)} want=${JSON.stringify(expected)}`);
}

console.log("── Score engine (PRD 3.4) ──");
check("classic 25m no task", computeStageProgress({ focusMinutes: 25, taskStatus: "none" }).stageProgress, 1);
check("classic 25m done",    computeStageProgress({ focusMinutes: 25, taskStatus: "completed" }).stageProgress, 1.5);
check("classic 25m carried", computeStageProgress({ focusMinutes: 25, taskStatus: "carried" }).stageProgress, 1);
check("sprint 15m no task",  computeStageProgress({ focusMinutes: 15, taskStatus: "none" }).stageProgress, 0.6);
check("deep_work 50m",       computeStageProgress({ focusMinutes: 50, taskStatus: "none" }).stageProgress, 2);
check("flow 90m",            computeStageProgress({ focusMinutes: 90, taskStatus: "none" }).stageProgress, 3.6);

console.log("\n── Sessions needed to complete a tree (PRD 3.4 table) ──");
const table: [string, number, "none" | "completed", number][] = [
  ["Sprint no task", 15, "none", 7], ["Sprint all done", 15, "completed", 5],
  ["Classic no task", 25, "none", 4], ["Classic all done", 25, "completed", 3],
  ["Deep no task", 50, "none", 2],   ["Deep all done", 50, "completed", 2],
  // NOTE: PRD 3.4 table claims 1 session for Flow/no-task, but its own formula
  // gives 90/25 = 3.6 points against a 4.0 threshold. The formula wins (PRD 11.3).
  ["Flow no task", 90, "none", 2],   ["Flow all done", 90, "completed", 1],
];
for (const [label, mins, status, expected] of table) {
  const per = computeStageProgress({ focusMinutes: mins, taskStatus: status }).stageProgress;
  check(label, Math.ceil(4 / per), expected);
}

console.log("\n── Local midnight detection (PRD 5.3) ──");
// IST (+330): local midnight = 18:30 UTC. The old hourly cron never matched it.
check("IST at 18:30 UTC",  isLocalMidnight(new Date("2026-09-22T18:30:00Z"), 330), true);
check("IST at 18:40 UTC",  isLocalMidnight(new Date("2026-09-22T18:40:00Z"), 330), true);
check("IST at 18:45 UTC",  isLocalMidnight(new Date("2026-09-22T18:45:00Z"), 330), false);
check("IST at 18:00 UTC",  isLocalMidnight(new Date("2026-09-22T18:00:00Z"), 330), false);
check("UTC+0 at 00:00",    isLocalMidnight(new Date("2026-09-22T00:00:00Z"), 0), true);
check("UTC-5 at 05:00",    isLocalMidnight(new Date("2026-09-22T05:00:00Z"), -300), true);
check("UTC-5 at 00:00",    isLocalMidnight(new Date("2026-09-22T00:00:00Z"), -300), false);
check("Nepal +345 @18:15",  isLocalMidnight(new Date("2026-09-22T18:15:00Z"), 345), true);
check("Chatham +765 @11:15",isLocalMidnight(new Date("2026-09-22T11:15:00Z"), 765), true);

// Every offset must hit the window exactly once per day, with no gaps.
console.log("\n── Every timezone gets exactly one midnight per day ──");
const offsets = [-720, -300, -210, 0, 330, 345, 540, 720, 765, 840];
for (const off of offsets) {
  let hits = 0;
  for (let m = 0; m < 1440; m += CRON_INTERVAL_MINUTES) {
    const d = new Date(Date.UTC(2026, 8, 22, Math.floor(m / 60), m % 60));
    if (isLocalMidnight(d, off)) hits++;
  }
  check(`offset ${off} fires once/day`, hits, 1);
}

console.log("\n── Daily tree date key uses the user's local day ──");
// 23:50 IST on the 22nd = 18:20 UTC on the 22nd → belongs to the 22nd.
check("IST 23:50 local", localDateKey(new Date("2026-09-22T18:20:00Z"), 330).toISOString().slice(0, 10), "2026-09-22");
// 00:10 IST on the 23rd = 18:40 UTC on the 22nd → belongs to the 23rd.
check("IST 00:10 local", localDateKey(new Date("2026-09-22T18:40:00Z"), 330).toISOString().slice(0, 10), "2026-09-23");
// UTC-5, 21:00 local on the 22nd = 02:00 UTC on the 23rd → belongs to the 22nd.
check("UTC-5 21:00 local", localDateKey(new Date("2026-09-23T02:00:00Z"), -300).toISOString().slice(0, 10), "2026-09-22");

console.log(fails === 0 ? "\nALL PASS" : `\n${fails} FAILURES`);
process.exit(fails === 0 ? 0 : 1);
