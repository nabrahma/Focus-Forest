import { useCallback, useMemo, useState } from 'react';
import { useStreak, useTreeCalendar, useTreeToday } from '../hooks/useForestData';
import { useAuthStore } from '../stores/authStore';
import { addDays, todayStr } from '../lib/forest';
import { CHAPTERS, type Chapter, chapterUnlocked, markSeen, mioLine, seenChapters } from './story';

/** Where the user is in the story: unlocked chapters, the next unseen one, and Mio's line for now. */
export function useStory(focusing = false) {
  const userId = useAuthStore(s => s.user?.id ?? 'guest');
  const { data: trees } = useTreeCalendar();
  const { data: today } = useTreeToday();
  const { data: streak } = useStreak();
  const [seenTick, setSeenTick] = useState(0);

  const progress = useMemo(
    () => ({ grownDays: (trees ?? []).filter(t => t.totalSessions > 0).length, bestStreak: streak?.longestStreak ?? 0 }),
    [trees, streak]
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seen = useMemo(() => seenChapters(userId), [userId, seenTick]);
  const unlocked = CHAPTERS.filter(c => chapterUnlocked(c, progress));
  const nextUnseen: Chapter | null = trees ? unlocked.find(c => !seen.has(c.id)) ?? null : null;

  const markRead = useCallback(
    (id: string) => {
      markSeen(userId, id);
      setSeenTick(n => n + 1);
    },
    [userId]
  );

  const yesterday = trees?.find(t => t.date === addDays(todayStr(), -1));
  const line = mioLine(
    {
      hour: new Date().getHours(),
      todaySessions: today?.totalSessions ?? 0,
      todayStage: today?.stage ?? 0,
      streak: streak?.currentStreak ?? 0,
      wiltedYesterday: !!yesterday?.isBare,
      focusing,
    },
    seenTick
  );

  return { progress, unlocked, seen, nextUnseen, markRead, line, ready: !!trees };
}
