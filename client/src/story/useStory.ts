import { useCallback, useEffect, useMemo, useState } from 'react';
import { useStreak, useTreeCalendar, useTreeToday } from '../hooks/useForestData';
import { useAuthStore } from '../stores/authStore';
import { addDays, todayStr } from '../lib/forest';
import { chapterWakes } from '../world/islets';
import { CHAPTERS, type Chapter, STORY_EVENT, chapterState, loadSave, markSeen, markTutorialDone, mioLine } from './story';

/**
 * Where the user is in the story: the save, each chapter's state, the next
 * chapter (and whether it's ready or waits for a session), and Mio's line now.
 */
export function useStory(focusing = false) {
  const userId = useAuthStore(s => s.user?.id ?? 'guest');
  const { data: trees } = useTreeCalendar();
  const { data: today } = useTreeToday();
  const { data: streak } = useStreak();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const on = () => setTick(n => n + 1);
    window.addEventListener(STORY_EVENT, on);
    return () => window.removeEventListener(STORY_EVENT, on);
  }, []);

  const progress = useMemo(
    () => ({ grownDays: (trees ?? []).filter(t => t.totalSessions > 0).length, bestStreak: streak?.longestStreak ?? 0 }),
    [trees, streak]
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const save = useMemo(() => loadSave(userId), [userId, tick]);
  const stateOf = useCallback((c: Chapter) => chapterState(c, progress, save), [progress, save]);

  const ready = !!trees;
  const pending = ready ? CHAPTERS.find(c => stateOf(c) === 'ready' || stateOf(c) === 'after-session') ?? null : null;
  /** The chapter Mio wants to tell now, if any. */
  const nextUnseen: Chapter | null = pending && stateOf(pending) === 'ready' ? pending : null;
  /** A chapter whose goal is met but which waits for one more finished session. */
  const waiting: Chapter | null = pending && stateOf(pending) === 'after-session' ? pending : null;

  const markRead = useCallback((id: string) => markSeen(userId, id), [userId]);
  const finishTutorial = useCallback(() => markTutorialDone(userId), [userId]);

  const yesterday = trees?.find(t => t.date === addDays(todayStr(), -1));
  // days since the last day with focus, before today
  const lastGrown = (trees ?? []).filter(t => t.totalSessions > 0 && t.date < todayStr()).reduce((m, t) => (t.date > m ? t.date : m), '');
  const daysAway = lastGrown ? Math.max(0, Math.round((Date.parse(todayStr()) - Date.parse(lastGrown)) / 86400000) - 1) : 0;
  const line = mioLine(
    {
      hour: new Date().getHours(),
      todaySessions: today?.totalSessions ?? 0,
      todayStage: today?.stage ?? 0,
      streak: streak?.currentStreak ?? 0,
      wiltedYesterday: !!yesterday?.isBare,
      daysAway,
      focusing,
      stirring: !!pending && chapterWakes(pending.n),
    },
    tick
  );

  return { progress, save, stateOf, nextUnseen, waiting, markRead, finishTutorial, line, ready };
}
