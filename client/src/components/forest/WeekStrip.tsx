import { Link } from 'react-router-dom';
import Tree from './Tree';
import { useWeek } from '../../hooks/useForestData';
import { isoWeekId, todayStr, weekDates, mondayOf, weekdayShort } from '../../lib/forest';
import { Skeleton, cx } from '../ui';
import type { DailyTree } from '../../types';

/** Week summary for a window title bar: "4/7 days" or "forest complete". */
export function useWeekHeadline() {
  const today = todayStr();
  const { data } = useWeek(isoWeekId(today));
  const grown = (data?.days ?? []).filter(d => d.totalSessions > 0).length;
  return { weekId: isoWeekId(today), grown, complete: !!data?.complete };
}

/**
 * This week's 7 day slots (PRD 3.12) — a mini version of the week box, each
 * day showing the tree it earned. Tapping opens the full weekly forest.
 */
export default function WeekStrip({ height = 118 }: { height?: number }) {
  const today = todayStr();
  const weekId = isoWeekId(today);
  const { data, isLoading } = useWeek(weekId);
  const dates = weekDates(mondayOf(today));
  const byDate = new Map((data?.days ?? []).map(d => [d.date, d]));

  return (
    <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
      {dates.map((date, i) =>
        isLoading ? (
          <Skeleton key={date} style={{ height }} />
        ) : (
          <DaySlot key={date} date={date} day={byDate.get(date)} today={today} index={i} weekId={weekId} height={height} />
        )
      )}
    </div>
  );
}

function DaySlot({ date, day, today, index, weekId, height }: { date: string; day?: DailyTree; today: string; index: number; weekId: string; height: number }) {
  const isToday = date === today;
  const future = date > today;
  const grown = (day?.totalSessions ?? 0) > 0;
  const bare = day?.isBare;
  const golden = (day?.glowLevel ?? 0) >= 3;
  const tree = Math.min(64, height * 0.52);

  return (
    <div>
      <Link
        to={`/calendar?week=${weekId}`}
        className={cx(
          'group relative flex flex-col items-center rounded-box border-[2.5px] pt-1.5 pb-1 transition-transform',
          future ? 'border-dashed border-ink/25' : 'border-ink hover:-translate-y-0.5',
          isToday ? 'bg-teal-soft shadow-neo-sm' : future ? 'bg-transparent' : 'bg-panel'
        )}
        style={{ height }}
        title={grown ? `${day!.totalSessions} session${day!.totalSessions > 1 ? 's' : ''}` : undefined}
        aria-label={`${weekdayShort(date)} ${date}${grown ? `, stage ${day?.stage}` : bare ? ', bare soil' : ''}`}
      >
        <span className={cx('ff-display text-[10px] sm:text-[11px] font-bold', future && 'text-ink/35')}>{isToday ? 'Today' : weekdayShort(date)}</span>
        <div className="flex-1 w-full flex items-end justify-center">
          {future ? null : bare ? (
            <Tree stage={0} bare size={tree} animated={false} />
          ) : grown ? (
            <Tree stage={day!.stage} glow={day!.glowLevel} size={tree} animated={golden} swayDelay={-index * 0.4} />
          ) : isToday ? (
            <Tree stage={0} size={tree} animated={false} />
          ) : (
            <span className="text-[11px] mb-4 text-ink/35">—</span>
          )}
        </div>
        <span className={cx('text-[10px] font-semibold tabular-nums', future ? 'text-ink/30' : 'text-ink/60')}>
          {bare ? 'Bare' : Number(date.slice(8))}
        </span>
      </Link>
    </div>
  );
}
