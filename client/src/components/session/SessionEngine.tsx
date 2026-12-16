import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { useSessionStore } from '../../stores/sessionStore';
import { abandonSession, onPhaseEnd } from '../../lib/sessionEngine';
import { awayAllowance, fmtAway, keepAwake } from '../../lib/presence';
import { useUserPreferences } from '../../hooks/useForestData';
import { preferencesApi } from '../../api';
import { formatClock } from '../../lib/forest';
import ReflectionModal from './ReflectionModal';
import ResultModal from './ResultModal';
import WitheredModal from './WitheredModal';

/**
 * SessionEngine — mounted once for the whole signed-in app. It watches the
 * clock, handles tab-leaving in Deep Focus mode, mirrors the countdown into the
 * tab title, and hosts the session popups so they appear on any screen.
 */
export default function SessionEngine() {
  const phase = useSessionStore(s => s.phase);
  const deadline = useSessionStore(s => s.deadline);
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

  // Time away from the app is added up over the whole focus block. Only Deep
  // Focus (opt-in) acts on it, and only on the total: a quick look at
  // something else never wilts a session, and peeking at the timer is fine.
  useEffect(() => {
    const onVisibility = () => {
      const s = useSessionStore.getState();
      if (s.phase !== 'focus') return;
      const now = Date.now();
      if (document.hidden) {
        if (!s.hiddenSince) s.set({ hiddenSince: now });
        return;
      }
      if (!s.hiddenSince) return;
      const away = now - s.hiddenSince;
      const total = s.hiddenMs + away;
      s.set({ hiddenMs: total, hiddenSince: null });
      if (!s.strictMode || away < 3000) return;
      const allowed = awayAllowance(s.phaseSeconds);
      if (total > allowed) void abandonSession('withered');
      else toast(`Away ${fmtAway(total)} so far · Deep Focus allows ${fmtAway(allowed)} in all`, { icon: '🌱' });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Keep the screen awake while focusing, so a phone that's set down never
  // locks itself mid-session. Re-taken whenever the app comes back.
  useEffect(() => {
    if (phase !== 'focus') {
      void keepAwake(false);
      return;
    }
    void keepAwake(true);
    const again = () => !document.hidden && void keepAwake(true);
    document.addEventListener('visibilitychange', again);
    return () => {
      document.removeEventListener('visibilitychange', again);
      void keepAwake(false);
    };
  }, [phase]);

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
