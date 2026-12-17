import toast from 'react-hot-toast';
import { sessionApi, preferencesApi } from '../api';
import { queryClient } from './queryClient';
import { getErrorCode } from './apiError';
import { useSessionStore } from '../stores/sessionStore';
import { getDurations, SESSIONS_PER_SET } from './forest';
import type { DailyTree, StreakData } from '../types';
import { useAuthStore } from '../stores/authStore';
import { noteFocusSession } from '../story/save';
import { awayAllowance, ring } from './presence';
import { flushOutbox, queueSession } from './outbox';
import { growthPreview } from './forest';
import type { AxiosError } from 'axios';

/** A session id for a block the server hasn't seen yet (started offline). */
const LOCAL = 'local:';
const isLocal = (id: string | null) => !!id && id.startsWith(LOCAL);
/** No response at all: offline, or the server unreachable (not a refusal). */
const unreachable = (err: unknown) => !(err as AxiosError)?.response;

/**
 * Session engine — every transition in the focus loop lives here so the
 * behaviour is identical no matter which screen is open when a timer ends.
 *
 * The server is the source of truth for growth: each focus block is registered
 * with POST /sessions/start and closed with /complete or /abandon, and the tree
 * and streak shown afterwards come from the /complete response.
 */

const store = () => useSessionStore.getState();
const patch = (p: Parameters<ReturnType<typeof store>['set']>[0]) => store().set(p);

/** A break that ended this long ago was missed — don't auto-start more focus. */
const STALE_BREAK_MS = 60_000;

function refreshForest() {
  queryClient.invalidateQueries({ queryKey: ['trees'] });
  queryClient.invalidateQueries({ queryKey: ['stats'] });
  queryClient.invalidateQueries({ queryKey: ['sessions'] });
  queryClient.invalidateQueries({ queryKey: ['user', 'preferences'] });
  queryClient.invalidateQueries({ queryKey: ['group'] });
  queryClient.invalidateQueries({ queryKey: ['groups'] });
  // a grown tree pays leaves and changes the island's score
  queryClient.invalidateQueries({ queryKey: ['island'] });
}

function startPhase(phase: 'focus' | 'break' | 'longBreak', minutes: number) {
  const seconds = Math.max(1, Math.round(minutes * 60));
  patch({ phase, phaseSeconds: seconds, deadline: Date.now() + seconds * 1000 });
}

/**
 * Begin a focus block: register it with the server, then start the clock.
 * `oneOff` runs a single block of that many minutes (a new keeper's first
 * seed, a gentle restart) without touching the saved timer settings.
 */
export async function beginFocus(taskText: string | null, oneOff?: number) {
  const s = store();
  if (s.phase === 'starting' || s.phase === 'focus') return;
  const focus = oneOff ?? getDurations({ variant: s.variant, customFocus: s.customFocus, customBreak: s.customBreak }).focus;
  const task = taskText?.trim() || null;

  const clientSessionId = crypto.randomUUID();
  patch({ phase: 'starting', taskText: task, focusMinutes: focus, witheredAt: null, hiddenMs: 0, hiddenSince: null, clientSessionId, localStart: null });
  try {
    const res = await sessionApi.start({
      variant: oneOff ? 'custom' : s.variant,
      focusMinutes: focus,
      taskText: task,
      clientSessionId,
      species: s.species,
    });
    patch({ sessionId: res.sessionId });
    startPhase('focus', focus);
    if (task) preferencesApi.update({ lastTaskText: task }).catch(() => undefined);
  } catch (err) {
    if (unreachable(err)) {
      // Offline: focus anyway. The block is logged when the connection is back.
      patch({ sessionId: LOCAL + clientSessionId, localStart: Date.now() });
      startPhase('focus', focus);
      toast('You’re offline. Focus anyway: this session syncs when you’re back.', { icon: '📡' });
      return;
    }
    console.error('Failed to start session', err);
    patch({ phase: 'idle', deadline: null });
    toast.error('Could not start the session. Try again.');
  }
}

/** Called by the ticker when the current phase reaches 00:00. */
export function onPhaseEnd() {
  const s = store();

  if (s.phase === 'focus') {
    // Deep Focus judges the whole block at its end: total time away, counted
    // up to the deadline, against the allowance.
    if (s.strictMode) {
      const end = Math.min(Date.now(), s.deadline ?? Date.now());
      const away = s.hiddenMs + (s.hiddenSince ? Math.max(0, end - s.hiddenSince) : 0);
      if (away > awayAllowance(s.phaseSeconds)) {
        void abandonSession('withered');
        return;
      }
    }
    patch({ hiddenSince: null });
    void ring('Session complete 🌱', s.taskText ? `Did you finish “${s.taskText}”?` : 'Your tree grew. Time for a break.');
    // PRD 3.3 — ask Done / Carry Forward when a task was set. A session with
    // no task is still a real session worth 1.0×, so it's logged right away.
    if (s.taskText) {
      patch({ phase: 'reflect', deadline: null });
    } else {
      void submitSession('none');
    }
    return;
  }

  if (s.phase === 'break' || s.phase === 'longBreak') {
    const late = s.deadline !== null && Date.now() - s.deadline > STALE_BREAK_MS;
    if (!late) void ring('Break’s over', s.autoNext && s.phase === 'break' ? 'The next session is starting.' : 'Start the next one when you’re ready.');
    if (s.phase === 'longBreak' || late || !s.autoNext) {
      // End of a set, the user wasn't around, or they start the next one
      // themselves (the default): nothing begins without them.
      patch({ ...idle(), completedInSet: s.phase === 'longBreak' ? 0 : s.completedInSet });
      if (s.phase === 'longBreak') toast.success('Set complete. Start another whenever you are ready.');
      else if (!late) toast('Break’s over. Start the next one when you’re ready.', { icon: '🌱' });
      return;
    }
    toast('Next session started', { icon: '🌱' });
    void beginFocus(s.carryForwardTask);
  }
}

function idle() {
  return { phase: 'idle' as const, deadline: null, phaseSeconds: 0, sessionId: null, taskText: null };
}

/** Close the focus block on the server and start the break. */
export async function submitSession(taskStatus: 'completed' | 'carried' | 'none') {
  const s = store();
  if (!s.sessionId) {
    patch(idle());
    toast.error('This session was not registered, so it could not be logged.');
    return;
  }

  const before = queryClient.getQueryData<DailyTree>(['trees', 'today']);
  const prevStreak = queryClient.getQueryData<StreakData>(['stats', 'streak'])?.currentStreak ?? 0;
  patch({ phase: 'submitting' });

  if (isLocal(s.sessionId)) {
    finishOffline(s, taskStatus, before, prevStreak);
    return;
  }

  try {
    const res = await sessionApi.complete(s.sessionId, taskStatus);

    const beforeProgress = before?.stageProgress ?? 0;
    queryClient.setQueryData<DailyTree>(['trees', 'today'], old =>
      old ? { ...old, ...res.tree } : old
    );
    queryClient.setQueryData<StreakData>(['stats', 'streak'], old =>
      old ? { ...old, currentStreak: res.streak.currentStreak, longestStreak: res.streak.longestStreak } : old
    );

    // A finished session is what lets Mio tell the next chapter.
    noteFocusSession(useAuthStore.getState().user?.id ?? 'guest');

    const completedInSet = s.completedInSet + 1;
    const longBreak = completedInSet >= SESSIONS_PER_SET;
    const { shortBreak, longBreak: longMinutes } = getDurations({ variant: s.variant, customFocus: s.customFocus, customBreak: s.customBreak });

    patch({
      lastResult: {
        before: { stage: before?.stage ?? 0, glowLevel: before?.glowLevel ?? 0, stageProgress: beforeProgress },
        after: { stage: res.tree.stage, glowLevel: res.tree.glowLevel, stageProgress: res.tree.stageProgress },
        delta: Math.round((res.tree.stageProgress - beforeProgress) * 100) / 100,
        taskStatus,
        taskText: s.taskText,
        streak: res.streak.currentStreak,
        streakIncreased: res.streak.currentStreak > prevStreak,
        focusMinutes: s.focusMinutes,
        species: res.tree.species ?? s.species,
      },
      // PRD 3.3: a carried task auto-fills the next session; Done clears it.
      carryForwardTask: taskStatus === 'carried' ? s.taskText : null,
      sessionId: null,
      completedInSet: longBreak ? 0 : completedInSet,
    });
    startPhase(longBreak ? 'longBreak' : 'break', longBreak ? longMinutes : shortBreak);
    refreshForest();
  } catch (err) {
    const code = getErrorCode(err);
    if (code === 'SESSION_NOT_ACTIVE' || code === 'SESSION_NOT_FOUND') {
      patch(idle());
      toast.error('That session had already ended on the server.');
      refreshForest();
      return;
    }
    if (code === 'SESSION_TOO_SHORT') {
      patch(idle());
      toast.error('Sessions need at least 80% of their focus time to count.');
      return;
    }
    // Back to the reflection popup — it offers a retry whether or not a task
    // was set, so a flaky network never loses a finished session.
    patch({ phase: 'reflect', deadline: null });
    toast.error('Could not save your session. Try again.');
  }
}

/**
 * A block that ran offline: queue it for the server and show the growth it
 * will count for, worked out the same way the server will.
 */
function finishOffline(s: ReturnType<typeof store>, taskStatus: 'completed' | 'carried' | 'none', before: DailyTree | undefined, prevStreak: number) {
  const start = s.localStart ?? Date.now() - s.focusMinutes * 60_000;
  queueSession({
    clientSessionId: s.clientSessionId ?? crypto.randomUUID(),
    variant: s.variant,
    focusMinutes: s.focusMinutes,
    taskText: s.taskText,
    taskStatus,
    species: s.species,
    startedAt: new Date(start).toISOString(),
    completedAt: new Date().toISOString(),
  });
  void flushOutbox().then(n => n && refreshForest());
  noteFocusSession(useAuthStore.getState().user?.id ?? 'guest');

  const delta = growthPreview(s.focusMinutes);
  const was = before?.stageProgress ?? 0;
  const now = Math.round((was + delta) * 100) / 100;
  const completedInSet = s.completedInSet + 1;
  const longBreak = completedInSet >= SESSIONS_PER_SET;
  const { shortBreak, longBreak: longMinutes } = getDurations({ variant: s.variant, customFocus: s.customFocus, customBreak: s.customBreak });
  patch({
    lastResult: {
      before: { stage: before?.stage ?? 0, glowLevel: before?.glowLevel ?? 0, stageProgress: was },
      after: { stage: Math.min(4, Math.floor(now)), glowLevel: before?.glowLevel ?? 0, stageProgress: now },
      delta,
      taskStatus,
      taskText: s.taskText,
      streak: prevStreak,
      streakIncreased: false,
      focusMinutes: s.focusMinutes,
      species: s.species,
    },
    carryForwardTask: taskStatus === 'carried' ? s.taskText : null,
    sessionId: null,
    localStart: null,
    completedInSet: longBreak ? 0 : completedInSet,
  });
  startPhase(longBreak ? 'longBreak' : 'break', longBreak ? longMinutes : shortBreak);
  toast('Saved on this device. It syncs when you’re back online.', { icon: '📡' });
}

/** Give up on the current focus block. The server marks it abandoned. */
export async function abandonSession(reason: 'user' | 'withered' = 'user') {
  const s = store();
  const id = s.sessionId;
  patch({ ...idle(), completedInSet: 0, witheredAt: reason === 'withered' ? Date.now() : null, localStart: null });
  if (id && !isLocal(id)) {
    try {
      await sessionApi.abandon(id);
    } catch (err) {
      console.error('Failed to abandon session', err);
    }
  }
  refreshForest();
  if (reason === 'user') toast('Session abandoned. Your tree did not grow this time.', { icon: '🍂' });
}

/** Skip the rest of a break and go straight to the next focus block. */
export function skipBreak() {
  const s = store();
  if (s.phase !== 'break' && s.phase !== 'longBreak') return;
  if (s.phase === 'longBreak') {
    patch({ ...idle(), completedInSet: 0 });
    return;
  }
  void beginFocus(s.carryForwardTask);
}

/** Stop after this break instead of continuing the set. */
export function endSet() {
  patch({ ...idle(), completedInSet: 0 });
}

/** Close the result. The break's clock starts now, so reading it never eats into rest. */
export function dismissResult() {
  const s = store();
  if ((s.phase === 'break' || s.phase === 'longBreak') && s.lastResult) {
    patch({ lastResult: null, deadline: Date.now() + s.phaseSeconds * 1000 });
    return;
  }
  patch({ lastResult: null });
}
