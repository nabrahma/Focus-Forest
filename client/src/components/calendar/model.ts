import type { DailyTree, GroupCalendarDay } from '../../types';
import type { ForestDay } from '../forest/WeekForest';

/**
 * One calendar day, whether it came from the solo calendar or a group.
 * Group days carry every member who studied; stage/glow are the best of them.
 */
export type CalDay = ForestDay;

export function soloDays(trees: DailyTree[] | undefined): Map<string, CalDay> {
  return new Map(
    (trees ?? []).map(t => [
      t.date,
      { date: t.date, stage: t.stage, glowLevel: t.glowLevel, isBare: t.isBare, totalSessions: t.totalSessions },
    ])
  );
}

export function groupDays(days: GroupCalendarDay[] | undefined, meId?: string): Map<string, CalDay> {
  return new Map(
    (days ?? []).map(d => {
      const studied = d.members.filter(m => m.totalSessions > 0 || m.stage > 0);
      return [
        d.date,
        {
          date: d.date,
          stage: studied.reduce((m, x) => Math.max(m, x.stage), 0),
          glowLevel: studied.reduce((m, x) => Math.max(m, x.glowLevel), 0),
          isBare: false,
          totalSessions: studied.reduce((n, x) => n + x.totalSessions, 0),
          members: studied.map(m => ({ userId: m.userId, name: m.name, stage: m.stage, glowLevel: m.glowLevel, isMe: m.userId === meId })),
        },
      ];
    })
  );
}

export function emptyDay(date: string): CalDay {
  return { date, stage: 0, glowLevel: 0, isBare: false, totalSessions: 0 };
}

/** PRD 3.6: a week is complete when all 7 days had at least one session. */
export function weekComplete(days: CalDay[]) {
  return days.length === 7 && days.every(d => d.totalSessions > 0 || (d.members?.length ?? 0) > 0);
}
