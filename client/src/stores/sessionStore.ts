import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { SessionVariant } from '../types';
import type { Species } from '../world/art';

/**
 * Session store — timer settings plus the live state of the focus loop.
 *
 * Everything is persisted so a refresh mid-session resumes the countdown
 * (it's driven by a wall-clock `deadline`, not by counting ticks) instead of
 * silently dropping a session the server still has open.
 *
 * Phase machine:
 *   idle ──start──▶ focus ──00:00──▶ reflect (task set) ──Done/Carry──▶ break
 *                         └─00:00, no task──────────────────────────▶ break
 *   break ──00:00──▶ focus (next session of the set)
 *   longBreak (after every 4th session) ──00:00──▶ idle
 */

export type Phase = 'idle' | 'starting' | 'focus' | 'reflect' | 'submitting' | 'break' | 'longBreak';

export interface SessionResult {
  before: { stage: number; glowLevel: number; stageProgress: number };
  after: { stage: number; glowLevel: number; stageProgress: number };
  delta: number;
  taskStatus: 'completed' | 'carried' | 'none';
  taskText: string | null;
  streak: number;
  streakIncreased: boolean;
  focusMinutes: number;
  species?: string | null;
}

interface SessionState {
  // Settings
  variant: SessionVariant;
  customFocus: number;
  customBreak: number;
  alwaysUseVariant: boolean;
  /** Deep Focus (opt-in): too much time away from the app wilts the session. */
  strictMode: boolean;
  /** Start the next focus block by itself when a break ends (opt-in). */
  autoNext: boolean;
  /** Tree species to plant (fixed on today's tree by its first session). */
  species: Species;
  /** Soft chiptune sounds for growth and dialogue. */
  sound: boolean;

  // Task carried into the next session (PRD 3.3 "Carry Forward")
  carryForwardTask: string | null;
  /** Stray thoughts parked during focus, to deal with after (not now). */
  parked: string[];

  // Live loop
  phase: Phase;
  deadline: number | null; // epoch ms when the current phase ends
  phaseSeconds: number; // full length of the current phase
  sessionId: string | null;
  focusMinutes: number;
  taskText: string | null;
  completedInSet: number; // 0–3; a long break follows the 4th
  /** Time spent away from the app during this focus block, and since when (if away now). */
  hiddenMs: number;
  hiddenSince: number | null;
  /** This block's id on the client, and when it started if the server couldn't be reached (offline). */
  clientSessionId: string | null;
  localStart: number | null;
  lastResult: SessionResult | null;
  witheredAt: number | null;

  set: (patch: Partial<SessionState>) => void;
  resetLoop: () => void;
}

const LOOP_DEFAULTS = {
  phase: 'idle' as Phase,
  deadline: null,
  phaseSeconds: 0,
  sessionId: null,
  focusMinutes: 25,
  taskText: null,
  completedInSet: 0,
  hiddenMs: 0,
  hiddenSince: null,
  clientSessionId: null,
  localStart: null,
};

export const useSessionStore = create<SessionState>()(
  persist(
    set => ({
      variant: 'classic',
      customFocus: 30,
      customBreak: 5,
      alwaysUseVariant: false,
      strictMode: false,
      autoNext: false,
      species: 'oak',
      sound: true,
      carryForwardTask: null,
      parked: [],
      ...LOOP_DEFAULTS,
      lastResult: null,
      witheredAt: null,

      set: patch => set(patch),
      resetLoop: () => set({ ...LOOP_DEFAULTS }),
    }),
    {
      name: 'ff-session',
      // v1: Deep Focus became opt-in. It was only ever on because it was the
      // default, and it failed honest phone sessions, so everyone starts off.
      version: 1,
      migrate: (old, version) => {
        const s = (old ?? {}) as Partial<SessionState>;
        return (version < 1 ? { ...s, strictMode: false, autoNext: false } : s) as SessionState;
      },
      storage: createJSONStorage(() => {
        // Private windows can throw on access — fall back to memory only.
        try {
          localStorage.setItem('ff-probe', '1');
          localStorage.removeItem('ff-probe');
          return localStorage;
        } catch {
          const mem = new Map<string, string>();
          return {
            getItem: k => mem.get(k) ?? null,
            setItem: (k, v) => void mem.set(k, v),
            removeItem: k => void mem.delete(k),
          };
        }
      }),
      // Transient UI results are not worth restoring.
      partialize: ({ lastResult, witheredAt, set: _s, resetLoop: _r, ...rest }) => rest,
    }
  )
);

// Dev-only handle for poking the loop from the console (e.g. ending a timer early).
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __ffSession: typeof useSessionStore }).__ffSession = useSessionStore;
}
