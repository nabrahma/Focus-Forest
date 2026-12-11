/**
 * Dev-only time warp: runs the focus timer `speed` times faster by pulling
 * its deadline in, so the live growth (every step, every stage-up) plays out
 * in seconds (slowing for the finale). Stops by itself when the focus phase
 * ends.
 */
import { useSessionStore } from '../stores/sessionStore';

const TICK = 100;
let timer: number | null = null;

export function stopWarp() {
  if (timer !== null) window.clearInterval(timer);
  timer = null;
}

export function warp(speed: number) {
  stopWarp();
  timer = window.setInterval(() => {
    const s = useSessionStore.getState();
    if (s.phase === 'starting') return;
    if (s.phase !== 'focus' || s.deadline === null) return stopWarp();
    // Ease off for the last 50 timer-seconds, where the tree reaches its
    // final stage, so its celebration plays before the session ends.
    const k = s.deadline - Date.now() > 50_000 ? speed : Math.min(speed, 10);
    s.set({ deadline: s.deadline - TICK * (k - 1) });
  }, TICK);
}

export const warping = () => timer !== null;
