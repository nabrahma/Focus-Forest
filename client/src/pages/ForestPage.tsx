import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSessionHistory, useStatsSummary, useStreak, useTreeCalendar } from '../hooks/useForestData';
import { useIsMobile } from '../hooks/useIsMobile';
import {
  addDays, formatMinutes, monthName, mondayOf, parseDateStr, shortDate, timeOf, toDateStr, todayStr, variantLabel, weekDates, weekdayShort,
} from '../lib/forest';
import { Button, Segmented, Skeleton, Stat, cx } from '../components/ui';
import { PageContainer, PageHeader } from '../components/layout/Brand';
import PixelTree from '../components/pixel/PixelTree';
import DayModal from '../components/garden/DayModal';
import type { CardDay } from '../components/pixel/DayCard';
import type { DailyTree } from '../types';

/**
 * Forest — everything you've grown, in one place: your garden by week, month or
 * year; one strip of numbers; the session log. Every day opens as a card.
 */
type View = 'week' | 'month' | 'year';

export default function ForestPage() {
  const [view, setView] = useState<View>('week');
  const [anchor, setAnchor] = useState(todayStr());
  const [openDay, setOpenDay] = useState<CardDay | null>(null);
  const { data: trees, isLoading } = useTreeCalendar();
  const { data: streak } = useStreak();
  const today = todayStr();

  const byDate = useMemo(() => new Map((trees ?? []).map(t => [t.date, t])), [trees]);
  const range = periodRange(view, anchor);
  const inRange = (trees ?? []).filter(t => t.date >= range.start && t.date <= range.end);

  const step = (dir: -1 | 1) => {
    const d = parseDateStr(anchor);
    if (view === 'week') setAnchor(addDays(anchor, dir * 7));
    else if (view === 'month') setAnchor(toDateStr(new Date(d.getFullYear(), d.getMonth() + dir, 1)));
    else setAnchor(toDateStr(new Date(d.getFullYear() + dir, 0, 1)));
  };
  const atPresent = range.end >= today;

  const open = (date: string) => {
    const t = byDate.get(date);
    if (date > today) return;
    setOpenDay(t ?? { date, stage: 0, glowLevel: 0, totalSessions: 0, sessionsWithTask: 0, isBare: true });
  };

  return (
    <PageContainer>
      <PageHeader
        title="Your forest"
        subtitle={
          streak?.currentStreak
            ? `${streak.currentStreak}-day streak · best ${streak.longestStreak}`
            : 'Every day you focus plants a tree here.'
        }
        right={
          <Segmented
            layoutId="forest-view"
            value={view}
            onChange={v => {
              setView(v);
              setAnchor(today);
            }}
            options={[
              { value: 'week', label: 'Week' },
              { value: 'month', label: 'Month' },
              { value: 'year', label: 'Year' },
            ]}
          />
        }
      />

      <section className="ff-card p-4 sm:p-5">
        <div className="flex items-center justify-between mb-4">
          <button onClick={() => step(-1)} className="w-9 h-9 inline-flex items-center justify-center rounded-px text-fog-muted hover:text-fog hover:bg-night-700" aria-label="Previous">
            <ChevronLeft size={20} />
          </button>
          <div className="font-pixel text-[19px]">{range.label}</div>
          <button
            onClick={() => step(1)}
            disabled={atPresent}
            className="w-9 h-9 inline-flex items-center justify-center rounded-px text-fog-muted hover:text-fog hover:bg-night-700 disabled:opacity-25 disabled:pointer-events-none"
            aria-label="Next"
          >
            <ChevronRight size={20} />
          </button>
        </div>

        {isLoading ? (
          <Skeleton className="h-[220px]" />
        ) : view === 'week' ? (
          <WeekPlot monday={mondayOf(anchor)} byDate={byDate} today={today} onOpen={open} />
        ) : view === 'month' ? (
          <MonthPlot anchor={anchor} byDate={byDate} today={today} onOpen={open} />
        ) : (
          <YearPlot year={parseDateStr(anchor).getFullYear()} byDate={byDate} today={today} onOpen={open} />
        )}

        <PeriodStats trees={inRange} />
      </section>

      <AllTime />
      <SessionLog />

      <DayModal day={openDay} onClose={() => setOpenDay(null)} />
    </PageContainer>
  );
}

function periodRange(view: View, anchor: string) {
  const d = parseDateStr(anchor);
  if (view === 'week') {
    const start = mondayOf(anchor);
    const end = addDays(start, 6);
    return { start, end, label: `${shortDate(start)} – ${shortDate(end)}` };
  }
  if (view === 'month') {
    const start = toDateStr(new Date(d.getFullYear(), d.getMonth(), 1));
    const end = toDateStr(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    return { start, end, label: `${monthName(d.getMonth(), true)} ${d.getFullYear()}` };
  }
  return { start: `${d.getFullYear()}-01-01`, end: `${d.getFullYear()}-12-31`, label: String(d.getFullYear()) };
}

type PlotProps = { byDate: Map<string, DailyTree>; today: string; onOpen: (date: string) => void };

function dayState(t: DailyTree | undefined, date: string, today: string) {
  if (date > today) return 'future' as const;
  if (t && t.totalSessions > 0) return 'grown' as const;
  if (date === today) return 'today' as const;
  return t ? ('bare' as const) : ('empty' as const);
}

// ── Week: seven big trees ─────────────────────────────────────────────────────
function WeekPlot({ monday, byDate, today, onOpen }: PlotProps & { monday: string }) {
  const wide = !useIsMobile(900);
  return (
    <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 sm:gap-3">
      {weekDates(monday).map(date => {
        const t = byDate.get(date);
        const state = dayState(t, date, today);
        return (
          <button
            key={date}
            onClick={() => onOpen(date)}
            disabled={state === 'future'}
            className={cx(
              'group relative rounded-px border-2 flex flex-col items-center pt-2 pb-1 transition-colors',
              state === 'future' ? 'ff-hatch border-night-700 cursor-default' : 'bg-night-900 border-night-600 hover:border-mint',
              date === today && '!border-mint'
            )}
          >
            <span className={cx('font-mono text-[10px] font-bold uppercase tracking-[0.1em]', date === today ? 'text-mint' : 'text-fog-dim')}>
              {date === today ? 'Today' : weekdayShort(date)}
            </span>
            <div className="flex-1 flex items-end justify-center mt-1" style={{ minHeight: wide ? 128 : 64 }}>
              {state === 'grown' ? (
                <PixelTree stage={t!.stage} glow={t!.glowLevel} scale={wide ? 2 : 1} animated={false} />
              ) : state === 'bare' || state === 'empty' ? (
                <PixelTree stage={0} scale={wide ? 2 : 1} animated={false} className="opacity-40" />
              ) : state === 'today' ? (
                <PixelTree stage={0} scale={wide ? 2 : 1} animated={false} />
              ) : null}
            </div>
            <span className="font-mono text-[10px] text-fog-dim">{parseDateStr(date).getDate()}</span>
          </button>
        );
      })}
    </div>
  );
}

// ── Month: a calendar of mini trees ──────────────────────────────────────────
function miniSrc(t: DailyTree | undefined, state: ReturnType<typeof dayState>) {
  if (state !== 'grown' || !t) return state === 'bare' ? '/sprites/mini-bare.png' : null;
  const s = Math.max(1, Math.min(4, t.stage));
  return `/sprites/mini-${s}${t.glowLevel >= 3 ? '-gold' : ''}.png`;
}

function MonthPlot({ anchor, byDate, today, onOpen }: PlotProps & { anchor: string }) {
  const wide = !useIsMobile(640);
  const d = parseDateStr(anchor);
  const first = toDateStr(new Date(d.getFullYear(), d.getMonth(), 1));
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const lead = (parseDateStr(first).getDay() + 6) % 7; // Monday-first
  const mini = wide ? 48 : 32;
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-2">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(w => (
          <span key={w} className="text-center font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-fog-dim">
            {wide ? w : w[0]}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {Array.from({ length: lead }, (_, i) => <span key={`lead-${i}`} />)}
        {Array.from({ length: last }, (_, i) => {
          const date = addDays(first, i);
          const t = byDate.get(date);
          const state = dayState(t, date, today);
          const src = miniSrc(t, state);
          return (
            <button
              key={date}
              onClick={() => onOpen(date)}
              disabled={state === 'future'}
              className={cx(
                'relative aspect-square rounded-px border-2 flex items-end justify-center pb-0.5 transition-colors',
                state === 'future' ? 'ff-hatch border-night-700 cursor-default' : 'bg-night-900 border-night-700 hover:border-mint',
                date === today && '!border-mint'
              )}
              aria-label={`${shortDate(date)}${state === 'grown' ? `, stage ${t?.stage}` : ''}`}
            >
              <span className={cx('absolute top-1 left-1.5 font-mono text-[10px] leading-none', date === today ? 'text-mint' : 'text-fog-dim')}>{i + 1}</span>
              {src && <img src={src} alt="" width={mini} height={mini} className="pixel" style={{ width: mini, height: mini }} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Year: one pixel per day ──────────────────────────────────────────────────
const HEAT = ['#165A4C', '#239063', '#1EBC73', '#91DB69'];

function YearPlot({ year, byDate, today, onOpen }: PlotProps & { year: number }) {
  const jan1 = `${year}-01-01`;
  const start = mondayOf(jan1);
  const weeks = Math.ceil((parseDateStr(`${year}-12-31`).getTime() - parseDateStr(start).getTime()) / (7 * 86_400_000)) + 1;
  return (
    <div className="overflow-x-auto ff-scroll pb-2">
      <div className="inline-grid grid-flow-col gap-[3px]" style={{ gridTemplateRows: 'repeat(7, 12px)' }}>
        {Array.from({ length: weeks * 7 }, (_, i) => {
          const date = addDays(start, i);
          if (!date.startsWith(String(year))) return <span key={date} className="w-3 h-3" />;
          const t = byDate.get(date);
          const state = dayState(t, date, today);
          const color =
            state === 'grown' && t
              ? t.glowLevel >= 3
                ? '#F9C22B'
                : HEAT[Math.max(0, Math.min(3, t.stage - 1))]
              : state === 'bare'
              ? '#45293F'
              : state === 'future'
              ? 'transparent'
              : '#1A2124';
          return (
            <button
              key={date}
              onClick={() => onOpen(date)}
              disabled={state === 'future'}
              title={shortDate(date)}
              className={cx('w-3 h-3 rounded-[2px]', state === 'future' && 'border border-night-700', date === today && 'outline outline-2 outline-mint')}
              style={{ background: color }}
            />
          );
        })}
      </div>
      <div className="flex items-center gap-2 mt-4 font-mono text-[10px] text-fog-dim">
        <span>Less</span>
        {['#1A2124', ...HEAT].map(c => (
          <span key={c} className="w-3 h-3 rounded-[2px]" style={{ background: c }} />
        ))}
        <span>More</span>
        <span className="w-3 h-3 rounded-[2px] ml-3" style={{ background: '#F9C22B' }} />
        <span>Golden</span>
        <span className="w-3 h-3 rounded-[2px] ml-3" style={{ background: '#45293F' }} />
        <span>Missed</span>
      </div>
    </div>
  );
}

// ── Numbers ──────────────────────────────────────────────────────────────────
function PeriodStats({ trees }: { trees: DailyTree[] }) {
  const grown = trees.filter(t => t.totalSessions > 0);
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 mt-6 pt-5 border-t-2 border-night-700">
      <Stat label="Days grown" value={grown.length} tone="mint" />
      <Stat label="Full trees" value={grown.filter(t => t.stage >= 4).length} />
      <Stat label="Sessions" value={grown.reduce((n, t) => n + t.totalSessions, 0)} />
      <Stat label="Golden days" value={grown.filter(t => t.glowLevel >= 3).length} tone="gold" />
    </div>
  );
}

function AllTime() {
  const { data } = useStatsSummary();
  if (!data) return null;
  return (
    <p className="font-mono text-[12px] text-fog-muted mt-4 px-1">
      All time · <span className="text-fog">{formatMinutes(data.totalMinutes)}</span> focused ·{' '}
      <span className="text-fog">{data.treesCompleted}</span> full trees · <span className="text-fog">{data.sessions}</span> sessions ·{' '}
      <span className="text-fog">{Math.round(data.taskCompletionRate * 100)}%</span> of tasks finished
    </p>
  );
}

function SessionLog() {
  const [open, setOpen] = useState(false);
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useSessionHistory(12);
  const sessions = data?.pages.flatMap(p => p.sessions) ?? [];
  return (
    <section className="mt-8">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between py-2" aria-expanded={open}>
        <h2 className="ff-h2">Session log</h2>
        <span className="font-mono text-[12px] text-fog-muted">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <div className="mt-3">
          {isLoading ? (
            <Skeleton className="h-40" />
          ) : sessions.length === 0 ? (
            <p className="text-[14px] text-fog-muted">No sessions yet — your first one starts on the Focus tab.</p>
          ) : (
            <ul className="divide-y-2 divide-night-700 border-y-2 border-night-700">
              {sessions.map(s => (
                <li key={s.id} className="flex items-center gap-3 py-2.5 text-[14px]">
                  <span className="font-mono text-[11px] text-fog-dim w-24 shrink-0">
                    {shortDate(toDateStr(new Date(s.createdAt)))} · {timeOf(s.createdAt)}
                  </span>
                  <span className="flex-1 min-w-0 truncate">{s.taskText || <span className="text-fog-muted">{variantLabel(s.variant)}</span>}</span>
                  <span className="font-mono text-[12px] text-fog-muted shrink-0 w-10 text-right">{s.focusMinutes}m</span>
                  <span
                    className={cx(
                      'ff-chip shrink-0 w-[86px] justify-center',
                      s.state === 'abandoned' ? 'border-rose/40 text-rose' : s.taskStatus === 'completed' ? 'border-gold/40 text-gold' : 'border-mint/40 text-mint'
                    )}
                  >
                    {s.state === 'abandoned' ? 'Withered' : s.taskStatus === 'completed' ? 'Golden' : s.taskStatus === 'carried' ? 'Carried' : 'Grown'}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {hasNextPage && (
            <Button variant="secondary" size="sm" className="mt-4" loading={isFetchingNextPage} onClick={() => fetchNextPage()}>
              Load more
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
