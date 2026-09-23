import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { useSessionStore } from '../../stores/sessionStore';
import { abandonSession, onPhaseEnd } from '../../lib/sessionEngine';
import { useUserPreferences } from '../../hooks/useForestData';
import { preferencesApi } from '../../api';
import { formatClock } from '../../lib/forest';
import ReflectionModal from './ReflectionModal';
import ResultModal from './ResultModal';
import WitheredModal from './WitheredModal';

/** How long the tab may be hidden during focus before the tree withers. */
const GRACE_MS = 10_000;

/**
 * SessionEngine — mounted once for the whole signed-in app. It watches the
 * clock, handles tab-leaving in Deep Focus mode, mirrors the countdown into the
 * tab title, and hosts the session popups so they appear on any screen.
 */
export default function SessionEngine() {
  const phase = useSessionStore(s => s.phase);
  const deadline = useSessionStore(s => s.deadline);
  const hiddenAt = useRef<number | null>(null);
  const { data: prefs } = useUserPreferences();
  const prefsHydrated = useRef(false);

  // PRD 3.2 "Always use this" follows the account, not just this browser:
  // hydrate once from the server, then write changes back.
  useEffect(() => {
    if (!prefs || prefsHydrated.current) return;
    prefsHydrated.current = true;
    const st = useSessionStore.getState();
    if (prefs.alwaysUseVariant && st.phase === 'idle') {
      st.set({ variant: prefs.selectedVariant, alwaysUseVariant: true });
    }
  }, [prefs]);

  useEffect(
    () =>
      useSessionStore.subscribe((st, prev) => {
        if (!prefsHydrated.current) return;
        if (st.variant !== prev.variant || st.alwaysUseVariant !== prev.alwaysUseVariant) {
          preferencesApi
            .update({ selectedVariant: st.variant, alwaysUseVariant: st.alwaysUseVariant })
            .catch(err => console.error('Failed to save timer preference', err));
        }
      }),
    []
  );

  // Recover from a refresh that landed mid-request.
  useEffect(() => {
    const s = useSessionStore.getState();
    if (s.phase === 'starting') s.set({ phase: 'idle', deadline: null, sessionId: null });
    if (s.phase === 'submitting') s.set({ phase: 'reflect', deadline: null });
  }, []);

  // Phase-end watcher. The countdown is wall-clock based, so a throttled
  // background tab or a sleeping laptop can't make the timer drift.
  useEffect(() => {
    if (deadline === null) return;
    const check = () => {
      const s = useSessionStore.getState();
      if (s.deadline !== null && Date.now() >= s.deadline && (s.phase === 'focus' || s.phase === 'break' || s.phase === 'longBreak')) {
        onPhaseEnd();
      }
    };
    check();
    const id = setInterval(check, 500);
    return () => clearInterval(id);
  }, [deadline]);

  // Deep Focus: leaving the tab during focus withers the tree (the Forest
  // mechanic), with a short grace period for accidental switches.
  useEffect(() => {
    const onVisibility = () => {
      const s = useSessionStore.getState();
      if (!s.strictMode) return;
      if (document.hidden) {
        if (s.phase === 'focus') hiddenAt.current = Date.now();
        return;
      }
      const away = hiddenAt.current ? Date.now() - hiddenAt.current : 0;
      hiddenAt.current = null;
      if (s.phase !== 'focus' || away === 0) return;
      if (away > GRACE_MS) {
        void abandonSession('withered');
      } else {
        toast('Stay with it — leaving for more than 10s withers your tree.', { icon: '🌱' });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Live countdown in the tab title while a timer runs.
  useEffect(() => {
    const base = 'FocusForest';
    if (deadline === null || (phase !== 'focus' && phase !== 'break' && phase !== 'longBreak')) {
      document.title = phase === 'reflect' ? 'Session complete · FocusForest' : base;
      return;
    }
    const label = phase === 'focus' ? 'Focus' : 'Break';
    const tick = () => {
      document.title = `${formatClock((deadline - Date.now()) / 1000)} · ${label} — ${base}`;
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      clearInterval(id);
      document.title = base;
    };
  }, [deadline, phase]);

  return (
    <>
      <ReflectionModal />
      <ResultModal />
      <WitheredModal />
    </>
  );
}
