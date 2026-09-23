import { Link } from 'react-router-dom';
import { Brain, CheckCircle2, CornerDownRight, Minus, SlidersHorizontal, Sparkles, Timer, Trees, Waves, XCircle, Zap } from 'lucide-react';
import { useSessionHistory, useStatsSummary, useStreak, useTreeToday, useWeekStats } from '../hooks/useForestData';
import { Button, Chip, CountUp, EmptyState, Skeleton, StatTile } from '../components/ui';
import { PageContainer } from '../components/layout/Brand';
import { Window } from '../components/retro';
import FlameArt from '../components/retro/Flame';
import WeekStrip from '../components/forest/WeekStrip';
import Tree from '../components/forest/Tree';
import { formatGrowth, formatMinutes, localDateOf, rangeLabel, shortDate, timeOf, todayStr, variantLabel } from '../lib/forest';
import type { Session, SessionVariant } from '../types';

export default function OverviewPage() {
  return (
    <PageContainer fit>
      <div className="grid gap-4 lg:gap-5 lg:h-full lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)] lg:grid-rows-[auto_minmax(0,1fr)]">
        <StreakWindow />
        <AllTimeWindow />
        <WeekWindow />
        <HistoryWindow />
      </div>
    </PageContainer>
  );
}

// ── Streak ────────────────────────────────────────────────────────────────────
function StreakWindow() {
  const { data: streak, isLoading } = useStreak();
  const { data: today } = useTreeToday();
  const n = streak?.currentStreak ?? 0;
  const studiedToday = (today?.totalSessions ?? 0) > 0 || streak?.lastActiveDate === todayStr();

  return (
    <Window title="Streak" bodyClassName="p-4 sm:p-5 flex items-center gap-4">
      <div className="flex-1 min-w-0">
        {isLoading ? (
          <Skeleton className="h-20 w-3/4" />
        ) : (
          <div className="ff-display font-bold leading-[0.9] tracking-[-0.04em]">
            <span className="text-[64px] sm:text-[76px] tabular-nums">
              <CountUp value={n} />
            </span>
            <span className="block text-[20px] sm:text-[22px] tracking-[-0.02em] mt-1">day streak</span>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {studiedToday ? (
            <Chip tone="mint">
              <CheckCircle2 size={12} /> Safe for today
            </Chip>
          ) : n > 0 ? (
            <Chip tone="gold">One session keeps it alive</Chip>
          ) : (
            <Chip tone="neutral">Start one today</Chip>
          )}
          <Chip tone="neutral">Best: {streak?.longestStreak ?? 0} days</Chip>
        </div>
      </div>
      <FlameArt size={92} lit={n > 0} />
    </Window>
  );
}

// ── All-time ─────────────────────────────────────────────────────────────────
function AllTimeWindow() {
  const { data, isLoading } = useStatsSummary();
  return (
    <Window title="All time" delay={0.05} bodyClassName="p-4 sm:p-5">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {isLoading || !data ? (
          [0, 1, 2, 3].map(i => <Skeleton key={i} className="h-[104px]" />)
        ) : (
          <>
            <StatTile label="Minutes" value={data.totalMinutes} hint={formatMinutes(data.totalMinutes)} accent="teal" />
            <StatTile label="Trees" value={data.treesCompleted} icon={<Trees size={16} />} hint="Full trees grown" accent="sage" />
            <StatTile label="Sessions" value={data.sessions} hint="Focus sessions" accent="peach" />
            <StatTile label="Tasks done" value={Math.round(data.taskCompletionRate * 100)} suffix="%" hint="Finished as planned" accent="gold" />
          </>
        )}
      </div>
    </Window>
  );
}

// ── This week ────────────────────────────────────────────────────────────────
function WeekWindow() {
  const { data } = useWeekStats();
  const tiles = [
    { label: 'Sessions', value: data?.sessions ?? 0, suffix: '' },
    { label: 'Focus minutes', value: data?.focusMinutes ?? 0, suffix: '' },
    { label: 'Tasks done', value: data?.tasksCompleted ?? 0, suffix: '' },
    { label: 'Completion', value: Math.round((data?.taskCompletionRate ?? 0) * 100), suffix: '%' },
  ];
  return (
    <Window
      title="This week"
      delay={0.1}
      className="lg:min-h-0"
      bodyClassName="p-3 sm:p-4 flex flex-col gap-4 lg:overflow-y-auto"
      actions={data && <span className="ff-display text-[11px] font-bold hidden sm:inline">{rangeLabel(data.weekStart, data.weekEnd)}</span>}
    >
      <WeekStrip height={100} />
      <div className="grid grid-cols-2 gap-3">
        {tiles.map(t => (
          <div key={t.label} className="ff-card !shadow-neo-sm px-3.5 py-2.5">
            <div className="ff-label">{t.label}</div>
            <div className="ff-display font-bold text-[26px] leading-none mt-1.5">
              <CountUp value={t.value} suffix={t.suffix} />
            </div>
          </div>
        ))}
      </div>
    </Window>
  );
}

// ── History log ──────────────────────────────────────────────────────────────
const VARIANT_ICON: Record<SessionVariant, typeof Zap> = {
  sprint: Zap,
  classic: Timer,
  deep_work: Brain,
  flow: Waves,
  custom: SlidersHorizontal,
};

function Outcome({ s }: { s: Session }) {
  if (s.state === 'abandoned')
    return (
      <Chip tone="red">
        <XCircle size={12} /> Withered
      </Chip>
    );
  if (s.taskStatus === 'completed')
    return (
      <Chip tone="gold">
        <Sparkles size={12} /> Golden
      </Chip>
    );
  if (s.taskStatus === 'carried')
    return (
      <Chip tone="neutral">
        <CornerDownRight size={12} /> Carried
      </Chip>
    );
  return (
    <Chip tone="mint">
      <CheckCircle2 size={12} /> Grown
    </Chip>
  );
}

function HistoryWindow() {
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useSessionHistory(20);
  const sessions = data?.pages.flatMap(p => p.sessions) ?? [];

  return (
    <Window
      title="Session history"
      delay={0.15}
      className="lg:min-h-0 max-h-[640px] lg:max-h-none"
      bodyClassName="ff-scroll"
      actions={data && <span className="ff-display text-[11px] font-bold">{data.pages[0].total} sessions</span>}
    >
      {isLoading ? (
        <div className="p-4 space-y-2.5">
          {[0, 1, 2, 3, 4].map(i => <Skeleton key={i} className="h-11" />)}
        </div>
      ) : sessions.length === 0 ? (
        <EmptyState
          art={<Tree stage={0} size={110} animated={false} />}
          title="No sessions yet"
          body="Your first focus session will appear here — along with the growth it earned."
          action={
            <Link to="/dashboard">
              <Button>Start a session</Button>
            </Link>
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <table className="hidden md:table w-full text-left">
            <thead className="sticky top-0 z-10 bg-cream">
              <tr className="border-b-[2.5px] border-ink">
                {['Date', 'Timer', 'Minutes', 'Task', 'Growth', 'Result'].map(h => (
                  <th key={h} className="ff-label !text-ink px-4 py-2.5 font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sessions.map(s => {
                const Icon = VARIANT_ICON[s.variant] ?? Timer;
                return (
                  <tr
                    key={s.id}
                    className="border-b-2 border-dashed border-ink/15 last:border-0 hover:bg-teal-soft/60 transition-colors"
                  >
                    <td className="px-4 py-2.5 text-[12px] whitespace-nowrap">
                      <span className="font-semibold">{shortDate(localDateOf(s.createdAt))}</span>
                      <span className="text-ink/50 ml-1.5">{timeOf(s.createdAt)}</span>
                    </td>
                    <td className="px-4 py-2.5 text-[12px] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Icon size={14} /> {variantLabel(s.variant)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[12px] font-bold tabular-nums">{s.focusMinutes}</td>
                    <td className="px-4 py-2.5 text-[12px] max-w-[240px] truncate">{s.taskText ?? <span className="text-ink/35">—</span>}</td>
                    <td className="px-4 py-2.5 text-[12px] font-bold tabular-nums">
                      {s.state === 'abandoned' ? <Minus size={13} className="text-ink/35" /> : `+${formatGrowth(s.stageProgress)}`}
                    </td>
                    <td className="px-4 py-2">
                      <Outcome s={s} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Mobile list */}
          <ul className="md:hidden divide-y-2 divide-dashed divide-ink/15">
            {sessions.map(s => {
              const Icon = VARIANT_ICON[s.variant] ?? Timer;
              return (
                <li key={s.id} className="px-4 py-3 flex items-center gap-3">
                  <span className="w-9 h-9 rounded-lg border-[2.5px] border-ink bg-teal-soft inline-flex items-center justify-center shrink-0">
                    <Icon size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold truncate">{s.taskText ?? `${variantLabel(s.variant)} session`}</div>
                    <div className="text-[12px] text-ink/60">
                      {shortDate(localDateOf(s.createdAt))} · {s.focusMinutes} min · {variantLabel(s.variant)}
                    </div>
                  </div>
                  <Outcome s={s} />
                </li>
              );
            })}
          </ul>

          {hasNextPage && (
            <div className="flex justify-center py-4">
              <Button variant="secondary" size="sm" onClick={() => fetchNextPage()} loading={isFetchingNextPage}>
                Load more
              </Button>
            </div>
          )}
        </>
      )}
    </Window>
  );
}
