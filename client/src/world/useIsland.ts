import { useMemo, useSyncExternalStore } from 'react';
import { useMyIsland, useStreak, useTreeCalendar, useTreeToday } from '../hooks/useForestData';
import type { IslandLayout } from '../types';
import { useAuthStore } from '../stores/authStore';
import { useSessionStore } from '../stores/sessionStore';
import { todayStr } from '../lib/forest';
import { type DayInput, type Progress, buildWorld } from './world';
import { useDevSky } from '../dev/devSky';
import { STORY_EVENT, loadSave } from '../story/save';

/** How many chapters of the story this keeper has read (it wakes the islands around). */
function useChaptersRead(userId: string) {
  return useSyncExternalStore(
    f => {
      window.addEventListener(STORY_EVENT, f);
      return () => window.removeEventListener(STORY_EVENT, f);
    },
    () => loadSave(userId).seen.length
  );
}

/**
 * The user's island, built from their whole tree history and their saved
 * layout (or `layoutOverride`, the working copy while building). `liveStage`
 * overrides today's tree while a session is running, so it grows on screen.
 */
export function useIsland(live?: { stage: number; glow?: number } | null, layoutOverride?: IslandLayout | null) {
  const { data: trees, isLoading } = useTreeCalendar();
  const mine = useMyIsland();
  // wait for the layout (or give up on it) so the island doesn't jump once it loads
  const layout = layoutOverride ?? mine.data?.layout;
  const layoutReady = !!layoutOverride || !mine.isLoading;
  const { data: todayTree } = useTreeToday();
  const { data: streak } = useStreak();
  const userId = useAuthStore(s => s.user?.id ?? 'guest');
  const picked = useSessionStore(s => s.species);
  const today = todayStr();

  const progress: Progress = useMemo(
    () => ({
      grownDays: (trees ?? []).filter(t => t.totalSessions > 0).length,
      bestStreak: streak?.longestStreak ?? 0,
    }),
    [trees, streak]
  );

  /** The story so far, as the islands around see it (see world/islets). */
  const read = useChaptersRead(userId);
  const sky = useDevSky() ?? read;

  const liveStage = live ? Math.min(4, Math.floor(live.stage)) : null;
  const liveGlow = live?.glow;

  const world = useMemo(() => {
    if (!trees || !layoutReady) return null;
    const days: DayInput[] = trees
      .filter(t => t.date !== today)
      .map(t => ({ date: t.date, stage: t.stage, glow: t.glowLevel, sessions: t.totalSessions, bare: t.isBare, species: t.species }));
    const t = todayTree ?? trees.find(x => x.date === today);
    days.push({
      date: today,
      stage: liveStage ?? t?.stage ?? 0,
      // the same continuous growth the grove showed (a sprout at 0.6, not a seed)
      growth: liveStage === null ? Math.min(4, Math.max(0.35, t?.stageProgress ?? t?.stage ?? 0)) : undefined,
      glow: liveGlow ?? t?.glowLevel ?? 0,
      sessions: t?.totalSessions ?? 0,
      bare: false,
      // until the first session fixes it, today's tree previews the picked species
      species: t?.species ?? picked,
    });
    return { ...buildWorld(days, today, progress, userId, layout), sky };
  }, [sky, trees, todayTree, today, progress, userId, liveStage, liveGlow, picked, layout, layoutReady]);

  return { world, progress, sky, isLoading, today };
}
