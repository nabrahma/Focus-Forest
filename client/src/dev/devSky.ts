import { useSyncExternalStore } from 'react';

/** Dev preview: pretend this many days have been grown when drawing the sky (null = the real number). */
const STEPS = [0, 5, 15, 30, 60, null];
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
