// Timer variant configuration for FocusForest — PRD section 3.2.
//
// IDs must match the Prisma `Variant` enum exactly:
//   sprint | classic | deep_work | flow | custom
//
// stageMultiplier is documentation only — the authoritative stage progress is
// computed server-side by the score engine as (focusMinutes / 25) × taskMultiplier.

export interface TimerVariant {
  id: "sprint" | "classic" | "deep_work" | "flow" | "custom";
  label: string;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  /** Stage progress earned per session at the 1.0× (no task / carried) multiplier. */
  stageProgress: number;
  isCustom?: boolean;
}

export const TIMER_VARIANTS: TimerVariant[] = [
  { id: "sprint",    label: "Sprint",    focusMinutes: 15, shortBreakMinutes: 3,  longBreakMinutes: 10, stageProgress: 0.6 },
  { id: "classic",   label: "Classic",   focusMinutes: 25, shortBreakMinutes: 5,  longBreakMinutes: 20, stageProgress: 1.0 },
  { id: "deep_work", label: "Deep Work", focusMinutes: 50, shortBreakMinutes: 10, longBreakMinutes: 30, stageProgress: 2.0 },
  { id: "flow",      label: "Flow",      focusMinutes: 90, shortBreakMinutes: 15, longBreakMinutes: 45, stageProgress: 3.6 },
  { id: "custom",    label: "Custom",    focusMinutes: 25, shortBreakMinutes: 5,  longBreakMinutes: 20, stageProgress: 1.0, isCustom: true },
];

export const VARIANT_IDS = ["sprint", "classic", "deep_work", "flow", "custom"] as const;
export type VariantId = (typeof VARIANT_IDS)[number];

/** Number of focus sessions before a long break is triggered (PRD 3.2). */
export const SESSIONS_BEFORE_LONG_BREAK = 4;

export function getVariant(id: string): TimerVariant | undefined {
  return TIMER_VARIANTS.find((v) => v.id === id);
}
