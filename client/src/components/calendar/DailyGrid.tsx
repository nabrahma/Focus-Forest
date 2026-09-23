import { useEffect, useMemo, useRef, useState } from 'react';
import TreeGlyph, { STAGE_BG } from '../forest/TreeGlyph';
import { addDays, longDate, mondayOf, monthName, parseDateStr, stageName } from '../../lib/forest';
import { cx } from '../ui';
import type { CalDay } from './model';

const CELL = 26;
const GAP = 4;
const WEEKS = 53; // a full year, scrolled so the current week is in view
const ROW_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

interface Props {
  days: Map<string, CalDay>;
  today: string;
  mode: 'solo' | 'group';
  groupSize?: number;
  onSelect: (day: CalDay) => void;
}

/**
 * GitHub-contribution-style grid (PRD 3.7): one column per week, one cell per
 * day, each cell a tiny tree at the stage and glow that day earned. Bare days
 * show dark earth. Scrolls horizontally, starting at the current week.
 */
export default function DailyGrid({ days, today, mode, groupSize = 5, onSelect }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ day: CalDay; x: number; y: number } | null>(null);

  const weeks = useMemo(() => {
    const start = addDays(mondayOf(today), -(WEEKS - 1) * 7);
    return Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
  }, [today]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

  const monthLabels = weeks.map((w, i) => {
    const first = parseDateStr(w[0]);
    const prev = i > 0 ? parseDateStr(weeks[i - 1][0]) : null;
    return !prev || prev.getMonth() !== first.getMonth() ? monthName(first.getMonth()) : '';
  });

  return (
    <div className="relative">
      <div ref={scroller} className="overflow-x-auto pb-3 -mx-1 px-1">
        <div className="inline-flex gap-3">
          {/* Row labels */}
          <div className="flex flex-col pt-6" style={{ gap: GAP }}>
            {ROW_LABELS.map((l, i) => (
              <div key={i} className="ff-label !text-[10px] flex items-center" style={{ height: CELL }}>
                {l}
              </div>
            ))}
          </div>

          <div>
            <div className="flex h-6" style={{ gap: GAP }}>
              {monthLabels.map((m, i) => (
                <div key={i} className="ff-label !text-[10px] !text-ink whitespace-nowrap" style={{ width: CELL }}>
                  {m}
                </div>
              ))}
            </div>
            <div className="flex" style={{ gap: GAP }}>
              {weeks.map((week, wi) => (
                <div key={wi} className="flex flex-col" style={{ gap: GAP }}>
                  {week.map(date => {
                    const future = date > today;
                    const day = days.get(date);
                    return (
                      <button
                        key={date}
                        disabled={future}
                        onClick={() => onSelect(day ?? { date, stage: 0, glowLevel: 0, isBare: false, totalSessions: 0 })}
                        onMouseEnter={e => {
                          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          setHover({ day: day ?? { date, stage: 0, glowLevel: 0, isBare: false, totalSessions: 0 }, x: r.left + r.width / 2, y: r.top });
                        }}
                        onMouseLeave={() => setHover(null)}
                        className={cx('relative block rounded-md transition-transform duration-150', future ? 'cursor-default' : 'cursor-pointer hover:scale-[1.18] hover:z-10')}
                        aria-label={`${longDate(date)}: ${describe(day, mode)}`}
                      >
                        {mode === 'group' ? (
                          <GroupCell day={day} future={future} today={date === today} groupSize={groupSize} />
                        ) : (
                          <TreeGlyph day={day} future={future} today={date === today} size={CELL} />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {hover && (
        <div
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-full bg-ink text-cream rounded-lg px-3 py-2 text-[11px] whitespace-nowrap shadow-neo-sm"
          style={{ left: hover.x, top: hover.y - 8 }}
        >
          <div className="font-bold">{longDate(hover.day.date)}</div>
          <div className="opacity-80">{describe(hover.day, mode)}</div>
        </div>
      )}

      <Legend mode={mode} />
    </div>
  );
}

function describe(day: CalDay | undefined, mode: 'solo' | 'group') {
  if (!day) return 'Nothing planted';
  if (mode === 'group') {
    const n = day.members?.length ?? 0;
    return n ? `${n} member${n > 1 ? 's' : ''} studied · ${day.totalSessions} sessions` : 'Nobody studied';
  }
  if (day.isBare) return 'Bare soil — no sessions';
  if (day.totalSessions === 0) return 'Nothing planted yet';
  return `${stageName(day.stage)} · ${day.totalSessions} session${day.totalSessions > 1 ? 's' : ''}${day.glowLevel ? ` · glow ${day.glowLevel}/4` : ''}`;
}

function GroupCell({ day, future, today, groupSize }: { day?: CalDay; future: boolean; today: boolean; groupSize: number }) {
  const n = day?.members?.length ?? 0;
  const level = n === 0 ? 0 : Math.max(1, Math.round((n / groupSize) * 4));
  const golden = (day?.glowLevel ?? 0) >= 3;
  return (
    <span
      className="inline-flex items-center justify-center ff-display font-bold text-[11px]"
      style={{
        width: CELL,
        height: CELL,
        background: n ? STAGE_BG[level] : 'transparent',
        color: level >= 3 ? '#FCF8F0' : '#1E1E1C',
        borderRadius: 6,
        border: n ? (today ? '2.5px solid #1E1E1C' : '1.5px solid #1E1E1C') : `1.5px dashed rgba(30,30,28,${future ? 0.2 : 0.32})`,
        boxShadow: golden ? 'inset 0 0 0 2px #EAB43E' : undefined,
      }}
    >
      {n || ''}
    </span>
  );
}

function Legend({ mode }: { mode: 'solo' | 'group' }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-3 text-[12px] text-ink/60">
      {mode === 'solo' ? (
        <>
          <span className="inline-flex items-center gap-1.5">
            <TreeGlyph day={{ stage: 0, isBare: true }} size={16} /> Bare
          </span>
          <span className="inline-flex items-center gap-1.5">
            {[1, 2, 3, 4].map(s => (
              <TreeGlyph key={s} day={{ stage: s, totalSessions: 1 }} size={16} />
            ))}
            Sprout → Full tree
          </span>
          <span className="inline-flex items-center gap-1.5">
            <TreeGlyph day={{ stage: 3, glowLevel: 3, totalSessions: 1 }} size={16} /> Golden ring = tasks finished
          </span>
        </>
      ) : (
        <span>Number = members who studied that day · gold ring = someone had a golden day</span>
      )}
    </div>
  );
}
