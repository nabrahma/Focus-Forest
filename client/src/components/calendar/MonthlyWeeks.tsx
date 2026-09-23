import { motion } from 'framer-motion';
import { ArrowRight, Check } from 'lucide-react';
import Tree from '../forest/Tree';
import { Chip, cx } from '../ui';
import { addDays, isoWeekId, mondayOf, rangeLabel, toDateStr, weekDates } from '../../lib/forest';
import { emptyDay, weekComplete, type CalDay } from './model';

interface Props {
  year: number;
  month: number; // 0-based
  days: Map<string, CalDay>;
  today: string;
  mode: 'solo' | 'group';
  onOpenWeek: (monday: string) => void;
}

/**
 * PRD 3.7 monthly view: one box per week of the month, stacked. Each box
 * shows its 7 trees and whether the weekly forest is complete. Boxes open
 * individually — nothing auto-expands.
 */
export default function MonthlyWeeks({ year, month, days, today, mode, onOpenWeek }: Props) {
  const first = toDateStr(new Date(year, month, 1));
  const last = toDateStr(new Date(year, month + 1, 0));
  const mondays: string[] = [];
  for (let m = mondayOf(first); m <= last; m = addDays(m, 7)) mondays.push(m);

  return (
    <div className="grid xl:grid-cols-2 gap-4">
      {mondays.map((monday, wi) => {
        const dates = weekDates(monday);
        const week = dates.map(d => days.get(d) ?? emptyDay(d));
        const complete = weekComplete(week);
        const grown = week.filter(d => d.totalSessions > 0 || (d.members?.length ?? 0) > 0).length;
        const started = monday <= today;

        return (
          <motion.button
            key={monday}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: wi * 0.06 }}
            onClick={() => started && onOpenWeek(monday)}
            disabled={!started}
            className={cx(
              'group text-left border-[2.5px] rounded-box p-3.5 sm:p-4 transition-all',
              started ? 'border-ink bg-panel hover:-translate-x-0.5 hover:-translate-y-0.5' : 'border-dashed border-ink/25 bg-transparent cursor-default',
              complete && '!bg-sage-soft'
            )}
            style={started ? { boxShadow: 'var(--shadow-neo)' } : undefined}
          >
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <div className="ff-display font-bold text-[15px]">Week {isoWeekId(monday).split('W')[1]}</div>
                <div className="ff-label">{rangeLabel(dates[0], dates[6])}</div>
              </div>
              <div className="flex items-center gap-2">
                {complete ? (
                  <Chip tone="green">
                    <Check size={12} strokeWidth={3} /> Complete
                  </Chip>
                ) : started ? (
                  <Chip tone="neutral">{grown} of 7 days</Chip>
                ) : (
                  <Chip tone="neutral" className="opacity-50">Upcoming</Chip>
                )}
                {started && <ArrowRight size={18} className="hidden sm:block transition-transform group-hover:translate-x-1" />}
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {week.map((d, i) => {
                const inMonth = d.date >= first && d.date <= last;
                const future = d.date > today;
                const members = d.members?.length ?? 0;
                return (
                  <div key={d.date} className={cx('flex flex-col items-center', !inMonth && 'opacity-40')}>
                    <div className="h-[58px] sm:h-[88px] w-full flex items-end justify-center [&>svg]:w-full [&>svg]:max-w-[84px] [&>svg]:h-auto">
                      {future ? (
                        <Tree stage={0} empty size={54} animated={false} className="opacity-40" />
                      ) : mode === 'group' ? (
                        members > 0 ? (
                          <Tree stage={Math.max(1, d.stage)} glow={d.glowLevel} size={60} animated={false} />
                        ) : (
                          <Tree stage={0} empty size={54} animated={false} />
                        )
                      ) : d.isBare ? (
                        <Tree stage={0} bare size={54} animated={false} />
                      ) : d.totalSessions > 0 ? (
                        <Tree stage={d.stage} glow={d.glowLevel} size={60} animated={false} />
                      ) : (
                        <Tree stage={0} empty size={54} animated={false} />
                      )}
                    </div>
                    <span className="ff-label !text-[10px] mt-1">
                      {['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}
                      {mode === 'group' && members > 0 && <span className="!text-ink"> ·{members}</span>}
                    </span>
                  </div>
                );
              })}
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}
