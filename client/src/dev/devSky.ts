import { useSyncExternalStore } from 'react';

/**
 * Dev preview: draw the sky as if this many chapters had been read (null = the
 * real save). 1 the prologue only, 3 the journal, 8 the answering light, 10 all.
 */
const STEPS = [1, 3, 8, 9, 10, null];
let step = STEPS.length - 1;
const subs = new Set<() => void>();

export function nextDevSky(): number | null {
  step = (step + 1) % STEPS.length;
  subs.forEach(f => f());
  return STEPS[step];
}

export const useDevSky = () =>
  useSyncExternalStore(
    f => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => STEPS[step]
  );
