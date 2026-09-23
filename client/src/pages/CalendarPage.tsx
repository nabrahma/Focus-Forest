import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Grid3x3, Mountain, User, Users } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useGroupCalendar, useGroupDetails, useGroups, useTreeCalendar } from '../hooks/useForestData';
import { Segmented, Skeleton, StatTile, cx } from '../components/ui';
import { PageContainer } from '../components/layout/Brand';
import { Window } from '../components/retro';
import DailyGrid from '../components/calendar/DailyGrid';
import MonthlyWeeks from '../components/calendar/MonthlyWeeks';
import WeekOverlay from '../components/calendar/WeekOverlay';
import DayDetailModal from '../components/calendar/DayDetailModal';
import { groupDays, soloDays, type CalDay } from '../components/calendar/model';
import { addDays, monthName, mondayOfWeekId, parseDateStr, todayStr } from '../lib/forest';

type View = 'grid' | 'month';

export default function CalendarPage() {
  const user = useAuthStore(s => s.user);
  const [params, setParams] = useSearchParams();
  const today = todayStr();
  const now = new Date();

  const source = params.get('group') ?? 'me';
  const view = (params.get('view') as View) ?? (params.get('week') ? 'month' : 'grid');
  const weekParam = params.get('week');
  const openMonday = weekParam ? mondayOfWeekId(weekParam) ?? (weekParam.match(/^\d{4}-\d{2}-\d{2}$/) ? weekParam : null) : null;

  const [ym, setYm] = useState(() => {
    const d = openMonday ? parseDateStr(openMonday) : now;
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [selected, setSelected] = useState<CalDay | null>(null);

  const update = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params);
      Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)));
      setParams(next, { replace: true });
    },
    [params, setParams]
  );

  const isGroup = source !== 'me';
  const groupId = isGroup ? source : null;
  const { data: groups } = useGroups();
  const { data: trees, isLoading: soloLoading } = useTreeCalendar();
  const { data: gDays, isLoading: groupLoading } = useGroupCalendar(groupId);
  const { data: group } = useGroupDetails(groupId);

  const days = useMemo(() => (isGroup ? groupDays(gDays, user?.id) : soloDays(trees)), [isGroup, gDays, trees, user?.id]);
  const loading = isGroup ? groupLoading : soloLoading;
  const activeGroupName = groups?.find(g => g.id === groupId)?.name;

  const stepMonth = (delta: number) =>
    setYm(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  const atCurrentMonth = ym.y === now.getFullYear() && ym.m === now.getMonth();

  return (
    <PageContainer fit>
      <div className="flex flex-col gap-4 lg:h-full">
        {/* Source + view */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex gap-2 overflow-x-auto pb-1 -mb-1">
            <SourceButton active={!isGroup} onClick={() => update({ group: null })} icon={<User size={14} />}>
              Me
            </SourceButton>
            {groups?.map(g => (
              <SourceButton key={g.id} active={groupId === g.id} onClick={() => update({ group: g.id })} icon={<Users size={14} />}>
                {g.name}
              </SourceButton>
            ))}
          </div>
          <Segmented
            layoutId="cal-view"
            value={view}
            onChange={v => update({ view: v, week: null })}
            options={[
              { value: 'grid', label: <span className="inline-flex items-center gap-1.5"><Grid3x3 size={13} /> Daily grid</span> },
              { value: 'month', label: <span className="inline-flex items-center gap-1.5"><Mountain size={13} /> Monthly forest</span> },
            ]}
          />
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={`${view}-${source}`}
            className="flex flex-col gap-4 lg:gap-5 lg:flex-1 lg:min-h-0"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            {view === 'grid' ? (
              <>
                <Window title={isGroup ? `${activeGroupName ?? 'Group'} · daily grid` : 'Your year'} bodyClassName="p-4 sm:p-5">
                  <h2 className="ff-h2 mb-4">{isGroup ? `${activeGroupName ?? 'Group'} — who showed up` : 'The last 12 months'}</h2>
                  {loading ? (
                    <Skeleton className="h-[250px]" />
                  ) : (
                    <DailyGrid days={days} today={today} mode={isGroup ? 'group' : 'solo'} groupSize={group?.memberCount ?? 5} onSelect={setSelected} />
                  )}
                </Window>
                <YearSummary days={days} today={today} group={isGroup} />
              </>
            ) : (
              <Window
                title="Monthly forest"
                className="lg:flex-1 lg:min-h-0"
                bodyClassName="flex flex-col min-h-0"
              >
                <div className="flex items-center justify-between px-4 py-3 border-b-[2.5px] border-ink shrink-0">
                  <button onClick={() => stepMonth(-1)} className="ff-btn ff-btn-secondary ff-btn-sm !w-9 !px-0" aria-label="Previous month">
                    <ChevronLeft size={17} />
                  </button>
                  <h2 className="ff-display font-bold text-[18px] md:text-[20px]">
                    {monthName(ym.m, true)} {ym.y}
                  </h2>
                  <button onClick={() => stepMonth(1)} disabled={atCurrentMonth} className="ff-btn ff-btn-secondary ff-btn-sm !w-9 !px-0" aria-label="Next month">
                    <ChevronRight size={17} />
                  </button>
                </div>
                <div className="ff-scroll p-3 sm:p-4 flex-1 min-h-0">
                  {loading ? (
                    <div className="grid xl:grid-cols-2 gap-4">
                      {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-[150px]" />)}
                    </div>
                  ) : (
                    <MonthlyWeeks year={ym.y} month={ym.m} days={days} today={today} mode={isGroup ? 'group' : 'solo'} onOpenWeek={m => update({ week: m, view: 'month' })} />
                  )}
                  <p className="text-[13px] text-ink/60 text-center mt-4">Open any week to walk through its forest.</p>
                </div>
              </Window>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <WeekOverlay
        monday={openMonday}
        days={days}
        today={today}
        mode={isGroup ? 'group' : 'solo'}
        title={isGroup ? activeGroupName : undefined}
        onClose={() => update({ week: null })}
        onNavigate={m => {
          const d = parseDateStr(m);
          setYm({ y: d.getFullYear(), m: d.getMonth() });
          update({ week: m });
        }}
      />

      <DayDetailModal
        day={selected}
        today={today}
        onClose={() => setSelected(null)}
        groupMode={isGroup}
        groupDay={isGroup && selected ? gDays?.find(d => d.date === selected.date) ?? { date: selected.date, members: [] } : null}
        meId={user?.id}
      />
    </PageContainer>
  );
}

/** The year in numbers, from the same days the grid shows. */
function YearSummary({ days, today, group }: { days: Map<string, CalDay>; today: string; group: boolean }) {
  const since = addDays(today, -364);
  const list = [...days.values()].filter(d => d.date >= since && d.date <= today);
  const grown = list.filter(d => d.totalSessions > 0 || (d.members?.length ?? 0) > 0).length;
  const full = group ? list.reduce((n, d) => n + (d.members ?? []).filter(m => m.stage >= 4).length, 0) : list.filter(d => d.stage >= 4).length;
  const golden = list.filter(d => d.glowLevel >= 4).length;
  const bare = group ? 0 : list.filter(d => d.isBare).length;
  const sessions = list.reduce((n, d) => n + d.totalSessions, 0);

  return (
    <Window title="Year in numbers" delay={0.06} className="lg:flex-1 lg:min-h-0" bodyClassName="p-4 sm:p-5 lg:ff-scroll">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatTile compact label="Days grown" value={grown} accent="sage" hint="Last 12 months" />
        <StatTile compact label="Full trees" value={full} accent="teal" />
        <StatTile compact label="Golden days" value={golden} accent="gold" />
        <StatTile compact label={group ? 'Sessions' : 'Bare days'} value={group ? sessions : bare} accent="peach" />
        <StatTile compact label={group ? 'Per active day' : 'Sessions'} value={group ? Math.round((sessions / Math.max(1, grown)) * 10) / 10 : sessions} decimals={group ? 1 : 0} className="col-span-2 md:col-span-1" />
      </div>
      <p className="text-[12px] text-ink/60 mt-4">
        Tap any day in the grid to see its tree and every session behind it. Bare days stay bare — the calendar never lies.
      </p>
    </Window>
  );
}

function SourceButton({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        'inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border-[2.5px] border-ink ff-display font-bold text-[12px] whitespace-nowrap transition-colors',
        active ? 'bg-teal shadow-neo-sm' : 'bg-panel hover:bg-teal-soft'
      )}
      aria-pressed={active}
    >
      {icon}
      {children}
    </button>
  );
}
