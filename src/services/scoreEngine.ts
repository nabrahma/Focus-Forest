// Score engine — RUNS SERVER-SIDE ONLY. Never expose this formula to the client.
//
// Formula:
//   stageProgress = focusMinutes / 25
//
// Growth pays for time on task only. Finishing your task used to multiply
// growth by 1.5, but "done" is self-reported, so the honest answer earned
// least and full trees (the rank metric) could be bought with a tick. A
// finished task now makes the tree bloom instead (glow; see treeService),
// which is cosmetic plus a leaf. taskMultiplier stays in the result, always
// 1, so older clients keep working.

export type TaskStatus = "completed" | "carried" | "none";

export interface ScoreInput {
  focusMinutes: number;
  taskStatus: TaskStatus;
}

export interface ScoreResult {
  stageProgress: number;
  taskMultiplier: number;
}

export function computeStageProgress(input: ScoreInput): ScoreResult {
  const taskMultiplier = 1.0;
  const stageProgress = input.focusMinutes / 25;

  // Round to 2 decimal places to avoid floating point drift in the DB
  return {
    stageProgress: Math.round(stageProgress * 100) / 100,
    taskMultiplier,
  };
}
