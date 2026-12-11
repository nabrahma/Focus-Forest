import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Maximize2, Minimize2, Settings2 } from 'lucide-react';
import { useSessionStore } from '../stores/sessionStore';
import { useTreeToday, useWeek } from '../hooks/useForestData';
import { useCountdown } from '../hooks/useCountdown';
import { useIsMobile } from '../hooks/useIsMobile';
import { abandonSession, beginFocus, endSet, skipBreak } from '../lib/sessionEngine';
import {
  POINTS_PER_TREE, SESSIONS_PER_SET, VARIANTS, formatClock, getDurations, growthPreview, isoWeekId, longDate, stageName, todayStr, variantLabel,
} from '../lib/forest';
import { Button, Modal, Skeleton, StageBar, cx } from '../components/ui';
import { PageContainer } from '../components/layout/Brand';
import PixelTree from '../components/pixel/PixelTree';
import PixelIcon from '../components/pixel/PixelIcon';
import VariantPickerModal from '../components/session/VariantPickerModal';
import type { SessionVariant } from '../types';

/**
 * Focus — the whole point of the app. Today's tree and a timer; nothing else.
 * Starting a session takes over the screen until the timer ends.
 */
export default function FocusPage() {
  const phase = useSessionStore(s => s.phase);
  const immersive = phase === 'focus' || phase === 'starting';
  return (
    <AnimatePresence mode="wait" initial={false}>
      {immersive ? (
        <motion.div key="session" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
          <FocusSession />
        </motion.div>
      ) : (
        <motion.div key="home" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <FocusHome />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Idle & break
// ─────────────────────────────────────────────────────────────────────────────
function FocusHome() {
  const phase = useSessionStore(s => s.phase);
  const onBreak = phase === 'break' || phase === 'longBreak';
  return (
    <PageContainer>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-6 lg:gap-10 items-start">
        <TodayCard warm={onBreak} />
        {onBreak ? <BreakPanel /> : <TimerPanel />}
      </div>
    </PageContainer>
  );
}

/** Today's tree as a collectible card — the dopamine lives here. */
function TodayCard({ projected, warm }: { projected?: number; warm?: boolean }) {
  const { data, isLoading } = useTreeToday();
  const { data: week } = useWeek(isoWeekId(todayStr()));
  const mobile = useIsMobile(640);
  const progress = data ? data.stageProgress ?? data.stage : 0;
  // While focusing, show the stage the tree is growing into.
  const shownStage = projected !== undefined ? Math.min(4, Math.floor(Math.max(progress, projected))) : data?.stage ?? 0;
  const scale = mobile ? 3 : 4;
  const grownDays = (week?.days ?? []).map(d => d.totalSessions > 0);
  const todayIdx = (new Date().getDay() + 6) % 7;

  return (
    <div className={cx('ff-mint p-3 sm:p-4 w-full max-w-[420px] mx-auto lg:mx-0 lg:ml-auto', warm && '!bg-gold')}>
      <div className="flex items-center gap-2 h-5 mb-2.5">
        <span className="ff-stripes text-night-900 h-3 w-14 rounded-[2px]" aria-hidden />
        <span className="font-mono text-[10px] font-bold tracking-[0.14em]">TODAY</span>
        <span className="ml-auto font-mono text-[10px] font-bold tracking-[0.1em]">{longDate(todayStr()).toUpperCase()}</span>
      </div>

      <div className={cx('ff-screen flex items-end justify-center', warm && '!bg-gold-soft !bg-none')} style={{ height: 64 * scale + 10 }}>
        {isLoading || !data ? (
          <Skeleton className="w-1/2 h-1/2 mb-6 !bg-mint-deep/30" />
        ) : (
          <PixelTree stage={shownStage} glow={data.glowLevel} scale={scale} growKey={`${data.date}-${shownStage}`} />
        )}
      </div>

      <div className="flex items-end justify-between gap-3 mt-3">
        <div className="min-w-0">
          <div className="font-mono text-[10px] font-bold tracking-[0.14em]">STAGE {shownStage}/4</div>
          <div className="font-pixel font-bold text-[28px] leading-none mt-1 truncate">{stageName(shownStage)}</div>
        </div>
        <div className="text-right shrink-0">
          <div className="font-mono text-[10px] font-bold tracking-[0.14em]">GROWTH</div>
          <div className="ff-num text-[16px] mt-1.5">
            {Math.min(progress, POINTS_PER_TREE).toFixed(1)}
            <span className="text-[11px]">/{POINTS_PER_TREE}</span>
          </div>
        </div>
      </div>
      <div className="mt-2.5">
        <StageBar value={progress} projected={projected} dark />
      </div>

      <div className="flex items-center justify-between gap-3 mt-3 pt-3 border-t-[3px] border-dotted border-night-900/40">
        <span className="font-mono text-[11px] font-bold">
          {data?.totalSessions ?? 0} session{data?.totalSessions === 1 ? '' : 's'} today
        </span>
        <span className="flex items-center gap-1" aria-label={`${grownDays.filter(Boolean).length} of 7 days grown this week`}>
          {Array.from({ length: 7 }, (_, i) => (
            <span
              key={i}
              className={cx('w-3 h-3 border-2 border-night-900', grownDays[i] ? 'bg-night-900' : '', i === todayIdx && !grownDays[i] && 'bg-night-900/25')}
            />
          ))}
        </span>
      </div>
    </div>
  );
}

const QUICK: SessionVariant[] = ['sprint', 'classic', 'deep_work', 'flow'];
const TASK_MAX = 120;

function TimerPanel() {
  const s = useSessionStore();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [task, setTask] = useState(s.carryForwardTask ?? '');
  const { focus, shortBreak, longBreak } = getDurations({ variant: s.variant, customFocus: s.customFocus, customBreak: s.customBreak });
  const starting = s.phase === 'starting';

  useEffect(() => {
    if (s.carryForwardTask) setTask(s.carryForwardTask);
  }, [s.carryForwardTask]);

  const pick = (variant: SessionVariant) => s.set({ variant, alwaysUseVariant: true });
  const start = () => void beginFocus(task.trim() || null);

  return (
    <div className="w-full max-w-[520px] mx-auto lg:mx-0">
      <div className="ff-label">Timer</div>
      <div className="grid grid-cols-4 gap-2 mt-3" role="radiogroup" aria-label="Session length">
        {QUICK.map(id => {
          const v = VARIANTS.find(x => x.id === id)!;
          const active = s.variant === id;
          return (
            <button
              key={id}
              role="radio"
              aria-checked={active}
              onClick={() => pick(id)}
              className={cx(
                'rounded-px border-2 py-2.5 px-1 text-center transition-colors',
                active ? 'bg-mint border-night-900 text-night-900 shadow-mint-sm' : 'bg-night-800 border-night-600 text-fog hover:border-night-500'
              )}
            >
              <div className="ff-num text-[17px]">{v.focus}</div>
              <div className={cx('font-mono text-[10px] font-bold uppercase tracking-[0.08em] mt-1.5', active ? 'text-night-900' : 'text-fog-muted')}>{v.label}</div>
            </button>
          );
        })}
      </div>
      <button
        onClick={() => setSettingsOpen(true)}
        className={cx(
          'mt-2 w-full h-10 rounded-px border-2 font-mono text-[12px] font-bold uppercase tracking-[0.08em] inline-flex items-center justify-center gap-2 transition-colors',
          s.variant === 'custom' ? 'bg-mint border-night-900 text-night-900' : 'border-night-600 text-fog-muted hover:text-fog hover:border-night-500'
        )}
      >
        <Settings2 size={14} /> {s.variant === 'custom' ? `Custom · ${s.customFocus} min` : 'Custom & timer settings'}
      </button>

      <div className="text-center my-7 sm:my-9">
        <div className="ff-num text-[56px] sm:text-[80px] text-fog">{formatClock(focus * 60)}</div>
        <div className="font-mono text-[12px] text-fog-muted mt-4">
          {variantLabel(s.variant)} · {shortBreak} min break · {longBreak} min after {SESSIONS_PER_SET}
        </div>
        <SetDots done={s.completedInSet} className="mt-3 justify-center" />
      </div>

      <form
        onSubmit={e => {
          e.preventDefault();
          start();
        }}
      >
        <label htmlFor="task" className="ff-label !text-fog">
          What are you working on? <span className="text-fog-dim normal-case tracking-normal">— optional</span>
        </label>
        <div className="relative mt-2">
          <input
            id="task"
            className="ff-input pr-14"
            placeholder="e.g. Finish chapter 4 notes"
            value={task}
            maxLength={TASK_MAX}
            onChange={e => setTask(e.target.value)}
          />
          {task && <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-fog-dim">{task.length}/{TASK_MAX}</span>}
        </div>
        <p className="text-[12px] mt-2 flex items-center gap-1.5 text-fog-muted">
          <PixelIcon name="sparkle" scale={1} className="text-gold shrink-0" />
          {s.carryForwardTask && task === s.carryForwardTask ? 'Carried over from your last session. ' : ''}
          Finish it for <b className="text-gold font-semibold">1.5× growth</b> (+{growthPreview(focus, 'completed')}) and a golden glow.
        </p>
        <Button type="submit" size="lg" block loading={starting} className="mt-6" icon={<PixelIcon name="play" scale={2} />}>
          Start focus
        </Button>
      </form>

      <VariantPickerModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

function SetDots({ done, className }: { done: number; className?: string }) {
  return (
    <div className={cx('flex items-center gap-1.5', className)} aria-label={`${done} of ${SESSIONS_PER_SET} sessions in this set`}>
      {Array.from({ length: SESSIONS_PER_SET }, (_, i) => (
        <span key={i} className={cx('w-2.5 h-2.5 border-2', i < done ? 'bg-mint border-mint' : 'border-night-500')} />
      ))}
    </div>
  );
}

function BreakPanel() {
  const s = useSessionStore();
  const left = useCountdown(s.deadline);
  const { focus } = getDurations({ variant: s.variant, customFocus: s.customFocus, customBreak: s.customBreak });
  const long = s.phase === 'longBreak';
  return (
    <div className="w-full max-w-[520px] mx-auto lg:mx-0 text-center lg:text-left">
      <span className="ff-chip border-gold/50 text-gold bg-gold/10">{long ? 'Long break' : 'Short break'}</span>
      <div className="ff-num text-[56px] sm:text-[80px] text-gold mt-6">{formatClock(left ?? 0)}</div>
      <p className="text-[15px] text-fog mt-5">Stretch, drink some water, look at something far away.</p>
      <p className="text-[13px] text-fog-muted mt-1.5">
        Up next: {variantLabel(s.variant)}, {focus} min{s.carryForwardTask ? ` · “${s.carryForwardTask}”` : ''}
      </p>
      <SetDots done={long ? SESSIONS_PER_SET : s.completedInSet} className="mt-4 justify-center lg:justify-start" />
      <div className="flex flex-col sm:flex-row gap-3 mt-8">
        <Button size="lg" variant="gold" onClick={skipBreak} className="flex-1">
          {long ? 'Finish set' : 'Skip break'}
        </Button>
        {!long && (
          <Button size="lg" variant="secondary" onClick={endSet} className="flex-1">
            Stop after break
          </Button>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Focus session — full screen, one job
// ─────────────────────────────────────────────────────────────────────────────
function FocusSession() {
  const s = useSessionStore();
  const { data: today } = useTreeToday();
  const left = useCountdown(s.deadline);
  const mobile = useIsMobile(640);
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);
  const [fullscreen, setFullscreen] = useState(() => !!document.fullscreenElement);

  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  const total = s.phaseSeconds || s.focusMinutes * 60;
  const remaining = s.phase === 'focus' ? left ?? total : total;
  const elapsed = total ? 1 - remaining / total : 0;
  // The tree grows live: today's progress plus this session's share so far.
  const base = today?.stageProgress ?? today?.stage ?? 0;
  const projected = base + growthPreview(s.focusMinutes) * elapsed;
  const stage = Math.min(4, Math.floor(projected));
  const segments = 24;
  const filled = Math.floor(elapsed * segments);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <div className="min-h-[100dvh] flex flex-col px-5 py-5 sm:px-8">
      <div className="flex items-center justify-between">
        <span className="ff-chip border-mint/50 text-mint bg-mint/10">
          <span className="w-2 h-2 bg-mint ff-pulse-dot" /> {variantLabel(s.variant)} · {s.focusMinutes} min
        </span>
        <button onClick={toggleFullscreen} className="w-10 h-10 inline-flex items-center justify-center rounded-px text-fog-muted hover:text-fog hover:bg-night-700" aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}>
          {fullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center text-center py-6">
        <PixelTree stage={stage} glow={today?.glowLevel ?? 0} scale={mobile ? 3 : 5} growKey={`live-${stage}`} />
        <div className="ff-num text-[52px] sm:text-[96px] mt-8 text-fog" aria-live="off">
          {s.phase === 'starting' ? formatClock(total) : formatClock(remaining)}
        </div>
        {/* Chunky segmented progress — a pixel hourglass for this session. */}
        <div className="flex gap-1 mt-6 w-full max-w-[420px]" aria-hidden>
          {Array.from({ length: segments }, (_, i) => (
            <span key={i} className={cx('flex-1 h-3 rounded-[2px]', i < filled ? 'bg-mint' : 'bg-night-700')} />
          ))}
        </div>
        <div className="mt-6 max-w-[520px]">
          {s.taskText ? (
            <>
              <div className="ff-label">Working on</div>
              <p className="font-pixel text-[22px] sm:text-[26px] leading-snug mt-2 break-words">{s.taskText}</p>
            </>
          ) : (
            <p className="text-[14px] text-fog-muted">No task set — every focused minute still grows the tree.</p>
          )}
        </div>
        <SetDots done={s.completedInSet} className="mt-6" />
      </div>

      <div className="flex justify-center pb-2">
        <Button variant="ghost" onClick={() => setConfirmGiveUp(true)} disabled={s.phase !== 'focus'}>
          Give up
        </Button>
      </div>

      <Modal open={confirmGiveUp} onClose={() => setConfirmGiveUp(false)} width={420} eyebrow="Give up" title="Stop this session?">
        <div className="flex gap-4 items-center">
          <PixelTree stage={3} withered scale={1} animated={false} />
          <p className="text-[14px] text-fog-muted">This session won’t count and its sapling withers. Today’s tree keeps everything it already earned.</p>
        </div>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 mt-6">
          <Button variant="secondary" onClick={() => setConfirmGiveUp(false)}>
            Keep focusing
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setConfirmGiveUp(false);
              void abandonSession('user');
            }}
          >
            Give up
          </Button>
        </div>
      </Modal>
    </div>
  );
}
