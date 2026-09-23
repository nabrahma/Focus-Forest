import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Coffee, CornerDownRight, Maximize2, Minimize2, Pause, Play, Settings2, SkipBack, SkipForward, Sparkles, Target } from 'lucide-react';
import { useSessionStore } from '../stores/sessionStore';
import { useStreak, useTreeToday, useWeek } from '../hooks/useForestData';
import { useCountdown } from '../hooks/useCountdown';
import { useIsMobile } from '../hooks/useIsMobile';
import { useSize } from '../hooks/useSize';
import { abandonSession, beginFocus, endSet, skipBreak } from '../lib/sessionEngine';
import {
  GLOW_NAMES, POINTS_PER_TREE, SESSIONS_PER_SET, VARIANTS, formatClock, getDurations, growthPreview, isoWeekId, stageName, todayStr, variantLabel,
} from '../lib/forest';
import { Button, Chip, Modal, Skeleton, StageBar, cx } from '../components/ui';
import { PageContainer } from '../components/layout/Brand';
import { IconComputer, Landscape, Meter, Window, clockText, useNow } from '../components/retro';
import Tree from '../components/forest/Tree';
import WeekStrip, { useWeekHeadline } from '../components/forest/WeekStrip';
import TimerRing from '../components/session/TimerRing';
import VariantPickerModal from '../components/session/VariantPickerModal';
import TaskPromptModal from '../components/session/TaskPromptModal';
import type { SessionVariant } from '../types';

export default function HomePage() {
  const phase = useSessionStore(s => s.phase);
  const immersive = phase === 'focus' || phase === 'starting' || phase === 'reflect' || phase === 'submitting';

  return (
    <AnimatePresence mode="wait" initial={false}>
      {immersive ? (
        <motion.div key="focus" className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
          <FocusView />
        </motion.div>
      ) : (
        <motion.div key="home" className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
          <IdleOrBreakView />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Today's tree, standing in the riso field
// ─────────────────────────────────────────────────────────────────────────────
function TreeScene({ projected, warm }: { projected?: number; warm?: boolean }) {
  const { data, isLoading } = useTreeToday();
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  // The tree fills the space between the chips and the growth card.
  const treeW = Math.max(110, Math.min(width * 0.66, (height - 118) / 1.1));
  const progress = data ? data.stageProgress ?? data.stage : 0;
  const shown = Math.max(progress, projected ?? 0);

  return (
    <Landscape golden={warm} className="h-full">
      <div ref={ref} className="absolute inset-0">
        {isLoading || !data ? (
          <div className="absolute inset-x-6 bottom-6 top-16 flex items-end justify-center">
            <Skeleton className="w-1/2 h-1/2 !bg-cream/40" />
          </div>
        ) : (
          <>
            <div className="absolute left-3 top-3 flex flex-wrap gap-1.5 z-10">
              <Chip tone="neutral" className="shadow-neo-sm">{stageName(data.stage)}</Chip>
              {data.glowLevel > 0 && (
                <Chip tone="gold" className="shadow-neo-sm">
                  <Sparkles size={12} /> {GLOW_NAMES[data.glowLevel]}
                </Chip>
              )}
            </div>
            {width > 0 && (
              <div className="absolute inset-x-0 flex justify-center" style={{ bottom: 66 }}>
                <Tree stage={data.stage} glow={data.glowLevel} size={treeW} growKey={`today-${data.date}-${data.stage}`} growOnce interactive />
              </div>
            )}
            <div className="absolute inset-x-3 bottom-3 ff-card !shadow-neo-sm px-3 py-2">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="ff-label !text-ink">Today’s growth</span>
                <span className="ff-display text-[12px] font-bold tabular-nums">
                  {Math.min(progress, POINTS_PER_TREE).toFixed(1)}
                  {projected !== undefined && projected > progress && progress < POINTS_PER_TREE && (
                    <span className="text-leaf"> → {Math.min(projected, POINTS_PER_TREE).toFixed(1)}</span>
                  )}{' '}
                  / {POINTS_PER_TREE}.0
                  {shown > POINTS_PER_TREE && <span className="text-[#A56F12]"> +{(shown - POINTS_PER_TREE).toFixed(1)}</span>}
                </span>
              </div>
              <StageBar value={progress} projected={projected} golden={data.glowLevel >= 4} />
            </div>
          </>
        )}
      </div>
    </Landscape>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Idle + break
// ─────────────────────────────────────────────────────────────────────────────
function IdleOrBreakView() {
  const s = useSessionStore();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerFromStart, setPickerFromStart] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const week = useWeekHeadline();
  const onBreak = s.phase === 'break' || s.phase === 'longBreak';

  const startFlow = () => {
    // PRD 2: Start → pick a variant (unless "Always use this") → task → focus.
    if (s.alwaysUseVariant) setTaskOpen(true);
    else {
      setPickerFromStart(true);
      setPickerOpen(true);
    }
  };
  const openSettings = () => {
    setPickerFromStart(false);
    setPickerOpen(true);
  };

  return (
    <PageContainer fit>
      <div className="grid gap-4 lg:gap-5 lg:h-full lg:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[270px_minmax(0,1fr)]">
        {/* System widgets */}
        <aside className="hidden lg:flex flex-col gap-5 min-h-0">
          <SystemWidget onStart={startFlow} />
          <NoteWidget />
        </aside>

        <div className="flex flex-col gap-4 lg:gap-5 min-h-0">
          <Window
            title={onBreak ? (s.phase === 'longBreak' ? 'Long break' : 'Break') : 'Today'}
            className="lg:flex-1 lg:min-h-0"
            bodyClassName="grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] rounded-b-[11px] overflow-hidden"
            actions={
              <button onClick={openSettings} className="w-7 h-7 inline-flex items-center justify-center rounded-md hover:bg-teal-soft" aria-label="Timer settings">
                <Settings2 size={16} />
              </button>
            }
          >
            <div className="h-[260px] sm:h-[300px] md:h-auto md:min-h-[340px] border-b-[2.5px] md:border-b-0 md:border-r-[2.5px] border-ink">
              <TreeScene warm={onBreak} />
            </div>
            {onBreak ? <BreakPanel /> : <IdlePanel onStart={startFlow} onSettings={openSettings} />}
          </Window>

          <Window
            title="This week"
            delay={0.08}
            className="shrink-0"
            bodyClassName="p-2.5 sm:p-3"
            actions={<span className="ff-display text-[11px] font-bold hidden sm:inline">{week.complete ? '✓ Forest complete' : `${week.grown} of 7 days`}</span>}
          >
            <WeekStrip height={104} />
          </Window>
        </div>
      </div>

      <VariantPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        confirmLabel={pickerFromStart ? 'Continue' : 'Save'}
        onConfirm={() => {
          if (pickerFromStart) setTimeout(() => setTaskOpen(true), 180);
        }}
      />
      <StartTaskPrompt open={taskOpen} onClose={() => setTaskOpen(false)} />
    </PageContainer>
  );
}

/** Ring size that fits the panel it lives in (width-bound on phones). */
function useRingSize(reserve: number) {
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  const mobile = useIsMobile(768);
  const byWidth = width - 36;
  const size = mobile ? Math.min(byWidth, 300) : Math.min(byWidth, height - reserve, 400);
  return [ref, Math.max(210, Math.floor(size || 260))] as const;
}

const QUICK: { id: SessionVariant; short: string }[] = [
  { id: 'sprint', short: 'Sprint' },
  { id: 'classic', short: 'Classic' },
  { id: 'deep_work', short: 'Deep' },
  { id: 'flow', short: 'Flow' },
];

function IdlePanel({ onStart, onSettings }: { onStart: () => void; onSettings: () => void }) {
  const s = useSessionStore();
  const { focus, shortBreak, longBreak } = getDurations({ variant: s.variant, customFocus: s.customFocus, customBreak: s.customBreak });
  const [ref, ring] = useRingSize(170);

  return (
    <div ref={ref} className="bg-cream flex flex-col items-center justify-center gap-4 px-4 py-5 min-h-0">
      <TimerRing size={ring} elapsed={0} ticks={s.completedInSet ? { total: SESSIONS_PER_SET, done: s.completedInSet } : undefined}>
        <span className="ff-label">{variantLabel(s.variant)} focus</span>
        <div className="ff-display font-bold tabular-nums leading-none mt-1.5" style={{ fontSize: Math.round(ring * 0.19) }}>
          {formatClock(focus * 60)}
        </div>
        <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }} className="mt-3.5">
          <Button size="lg" onClick={onStart} className="!px-9" icon={<Play size={17} fill="currentColor" />}>
            Start
          </Button>
        </motion.div>
      </TimerRing>

      <div className="flex flex-wrap justify-center gap-1.5" role="radiogroup" aria-label="Timer">
        {QUICK.map(q => {
          const v = VARIANTS.find(x => x.id === q.id)!;
          const active = s.variant === q.id;
          return (
            <button
              key={q.id}
              role="radio"
              aria-checked={active}
              onClick={() => s.set({ variant: q.id })}
              className={cx('ff-chip !h-8 !px-3 transition-colors', active ? 'bg-teal shadow-neo-sm' : 'bg-panel hover:bg-teal-soft')}
            >
              {q.short} {v.focus}m
            </button>
          );
        })}
        <button onClick={onSettings} className={cx('ff-chip !h-8 !px-3', s.variant === 'custom' ? 'bg-teal shadow-neo-sm' : 'bg-panel hover:bg-teal-soft')}>
          {s.variant === 'custom' ? `Custom ${s.customFocus}m` : 'Custom…'}
        </button>
      </div>

      <div className="flex flex-col items-center gap-1.5 text-center">
        {s.carryForwardTask && (
          <Chip tone="gold" className="max-w-[300px] !h-auto py-1">
            <CornerDownRight size={12} className="shrink-0" />
            <span className="truncate">Carried over: {s.carryForwardTask}</span>
          </Chip>
        )}
        <p className="text-[12px] text-ink/60">
          {shortBreak} min break after each session · {longBreak} min after four
        </p>
      </div>
    </div>
  );
}

function BreakPanel() {
  const s = useSessionStore();
  const left = useCountdown(s.deadline);
  const { focus } = getDurations({ variant: s.variant, customFocus: s.customFocus, customBreak: s.customBreak });
  const [ref, ring] = useRingSize(130);
  const elapsed = left !== null && s.phaseSeconds ? 1 - left / s.phaseSeconds : 0;
  const long = s.phase === 'longBreak';

  return (
    <div ref={ref} className="bg-mustard-soft/60 flex flex-col items-center justify-center gap-4 px-4 py-5 min-h-0">
      <TimerRing size={ring} elapsed={elapsed} color="#EAB43E" ticks={{ total: SESSIONS_PER_SET, done: long ? SESSIONS_PER_SET : s.completedInSet }}>
        <Chip tone="gold">
          <Coffee size={12} /> {long ? 'Long break' : 'Short break'}
        </Chip>
        <div className="ff-display font-bold tabular-nums leading-none mt-2" style={{ fontSize: Math.round(ring * 0.19) }}>
          {formatClock(left ?? 0)}
        </div>
        <Button className="mt-3.5" onClick={skipBreak}>
          {long ? 'Finish set' : 'Skip break'}
        </Button>
      </TimerRing>
      <div className="text-center space-y-1.5">
        <p className="text-[12px] text-ink/65">Stretch, hydrate, look at something far away.</p>
        <p className="text-[12px] text-ink/60">
          Next up: {variantLabel(s.variant)}, {focus} min{s.carryForwardTask ? ` · “${s.carryForwardTask}”` : ''}
        </p>
        {!long && (
          <button onClick={endSet} className="ff-link !text-[11px]">
            Stop after this break
          </button>
        )}
      </div>
    </div>
  );
}

function StartTaskPrompt({ open, onClose }: { open: boolean; onClose: () => void }) {
  const phase = useSessionStore(s => s.phase);
  useEffect(() => {
    if (phase === 'focus') onClose();
  }, [phase, onClose]);
  return <TaskPromptModal open={open} onClose={onClose} starting={phase === 'starting'} onStart={task => void beginFocus(task)} />;
}

// ─────────────────────────────────────────────────────────────────────────────
// System widgets (the "11:28 AM · vol / cpu / ram" monitor)
// ─────────────────────────────────────────────────────────────────────────────
const CYCLE: SessionVariant[] = ['sprint', 'classic', 'deep_work', 'flow'];

function SystemWidget({ onStart }: { onStart: () => void }) {
  const now = useNow(10_000);
  const { data: today } = useTreeToday();
  const { data: week } = useWeek(isoWeekId(todayStr()));
  const variant = useSessionStore(s => s.variant);
  const set = useSessionStore(s => s.set);
  const customFocus = useSessionStore(s => s.customFocus);
  const customBreak = useSessionStore(s => s.customBreak);
  const { focus } = getDurations({ variant, customFocus, customBreak });

  const progress = today ? today.stageProgress ?? today.stage : 0;
  const total = today?.totalSessions ?? 0;
  const golden = today?.sessionsWithTask ?? 0;
  const grown = (week?.days ?? []).filter(d => d.totalSessions > 0).length;

  const cycle = (dir: 1 | -1) => {
    const i = Math.max(0, CYCLE.indexOf(variant));
    set({ variant: CYCLE[(i + dir + CYCLE.length) % CYCLE.length] });
  };

  const track = `${today ? stageName(today.stage) : 'Seed'} · ${total} session${total === 1 ? '' : 's'} today · ${variantLabel(variant)} ${focus}m`;

  return (
    <Window title="At a glance" bodyClassName="px-4 pt-4 pb-4 flex flex-col items-center">
      <IconComputer size={54} />
      <div className="ff-display font-bold text-[28px] leading-none mt-2 tabular-nums">{clockText(now)}</div>
      <div className="w-full space-y-2.5 mt-5">
        <Meter label="Growth" value={progress / POINTS_PER_TREE} color="#A8D5D3" right={`${Math.min(progress, POINTS_PER_TREE).toFixed(1)}`} title="Today's growth toward a full tree" />
        <Meter label="Golden" value={total ? golden / total : 0} color="#CFE6C4" right={`${golden}/${total}`} title="Sessions where you finished your task" />
        <Meter label="Week" value={grown / 7} color="#F4BFA2" right={`${grown}/7`} title="Days grown this week" />
      </div>

      <div className="w-full mt-5 flex items-center gap-3">
        <div className="w-14 h-14 shrink-0 rounded-lg border-[2.5px] border-ink overflow-hidden bg-sky flex items-end justify-center">
          <Tree stage={today?.stage ?? 0} glow={today?.glowLevel ?? 0} size={56} animated={false} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="overflow-hidden ff-display text-[12px] font-bold" aria-label={track}>
            <span className="ff-marquee" aria-hidden>
              <span className="pr-8">{track}</span>
              <span className="pr-8">{track}</span>
            </span>
          </div>
          <div className="flex items-center justify-center gap-4 mt-1.5">
            <button onClick={() => cycle(-1)} className="hover:text-sky-deep" aria-label="Previous timer">
              <SkipBack size={16} fill="currentColor" />
            </button>
            <button onClick={onStart} className="hover:text-sky-deep" aria-label="Start focus">
              <Play size={17} fill="currentColor" />
            </button>
            <button onClick={() => cycle(1)} className="hover:text-sky-deep" aria-label="Next timer">
              <SkipForward size={16} fill="currentColor" />
            </button>
          </div>
        </div>
      </div>
    </Window>
  );
}

function NoteWidget() {
  const s = useSessionStore();
  const { data: streak } = useStreak();
  const { focus, shortBreak, longBreak } = getDurations({ variant: s.variant, customFocus: s.customFocus, customBreak: s.customBreak });
  const rows: [string, string][] = [
    ['Next', `${variantLabel(s.variant)}, ${focus} min`],
    ['Break', `${shortBreak} min, then ${longBreak}`],
    ['Bonus', 'Finish a task: 1.5×'],
    ['Streak', `${streak?.currentStreak ?? 0} days`],
  ];
  return (
    <Window title="Up next" delay={0.1} className="mt-auto" bodyClassName="px-4 py-3">
      {s.carryForwardTask && (
        <p className="text-[12px] leading-snug mb-2">
          <span className="font-bold">Carried over:</span> {s.carryForwardTask}
        </p>
      )}
      <dl className="grid grid-cols-[62px_1fr] gap-y-1 text-[12px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink/55">{k}</dt>
            <dd className="font-semibold truncate">{v}</dd>
          </div>
        ))}
      </dl>
      <span className="inline-block w-2 h-3.5 bg-ink align-middle mt-1.5 ff-blink" aria-hidden />
    </Window>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Focus — one full-screen window
// ─────────────────────────────────────────────────────────────────────────────
function FocusView() {
  const s = useSessionStore();
  const { data: today } = useTreeToday();
  const left = useCountdown(s.deadline);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [fullscreen, setFullscreen] = useState(() => !!document.fullscreenElement);
  const [ref, ring] = useRingSize(150);

  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  const total = s.phaseSeconds || s.focusMinutes * 60;
  const remaining = s.phase === 'focus' ? left ?? total : s.phase === 'starting' ? total : 0;
  const elapsed = total ? 1 - remaining / total : 0;
  // Live preview of the growth this session is accruing (the server decides
  // the real number when the session is logged).
  const base = today?.stageProgress ?? today?.stage ?? 0;
  const projected = base + growthPreview(s.focusMinutes) * elapsed;

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <PageContainer fit>
      <Window
        title={`${variantLabel(s.variant)} · ${s.focusMinutes} min`}
        className="lg:h-full"
        bodyClassName="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] rounded-b-[11px] overflow-hidden"
        actions={
          <button onClick={toggleFullscreen} className="w-7 h-7 inline-flex items-center justify-center rounded-md hover:bg-teal-soft" aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}>
            {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        }
      >
        <div className="h-[260px] sm:h-[320px] lg:h-auto order-2 lg:order-1 border-t-[2.5px] lg:border-t-0 lg:border-r-[2.5px] border-ink">
          <TreeScene projected={projected} />
        </div>

        <div ref={ref} className="order-1 lg:order-2 bg-cream flex flex-col items-center justify-between gap-4 px-4 py-5 min-h-0">
          {/* Task reminder, pinned at the top (PRD 3.3) */}
          <motion.div initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className={cx('ff-card w-full max-w-[440px] px-4 py-3 flex items-center gap-3', s.taskText ? '!bg-mustard-soft' : '')}>
            <span className="w-9 h-9 shrink-0 rounded-lg border-[2.5px] border-ink bg-panel inline-flex items-center justify-center">
              <Target size={17} />
            </span>
            <div className="min-w-0">
              <div className="ff-label">{s.taskText ? 'Your task' : 'No task set'}</div>
              <div className="ff-display font-bold text-[14px] truncate">{s.taskText ?? 'Just focus — every minute still grows the tree'}</div>
            </div>
          </motion.div>

          <TimerRing size={ring} elapsed={elapsed} ticks={{ total: SESSIONS_PER_SET, done: s.completedInSet }}>
            <span className="ff-label flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-leaf ff-pulse-dot" /> Focusing
            </span>
            <div className="ff-display font-bold tabular-nums leading-none mt-2" style={{ fontSize: Math.round(ring * 0.2) }}>
              {formatClock(remaining)}
            </div>
            <div className="text-[12px] text-ink/60 mt-2">+{growthPreview(s.focusMinutes)} growth when it ends</div>
          </TimerRing>

          <button onClick={() => setConfirmAbandon(true)} className="ff-link inline-flex items-center gap-1.5" disabled={s.phase !== 'focus'}>
            <Pause size={13} /> Abandon session
          </button>
        </div>
      </Window>

      <Modal open={confirmAbandon} onClose={() => setConfirmAbandon(false)} width={440} eyebrow="Abandon session" title="Abandon this session?">
        <div className="flex gap-4 items-center">
          <Tree stage={2} withered size={110} animated={false} />
          <p className="text-[13px] text-ink/65">This session won’t count and your tree won’t grow from it. Everything you already grew today stays.</p>
        </div>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 mt-6">
          <Button variant="secondary" onClick={() => setConfirmAbandon(false)} data-autofocus>
            Keep focusing
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setConfirmAbandon(false);
              void abandonSession('user');
            }}
          >
            Abandon
          </Button>
        </div>
      </Modal>
    </PageContainer>
  );
}
