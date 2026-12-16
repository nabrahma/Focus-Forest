import LofiKey from '../components/LofiKey';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import { buildGrove } from '../world/world';
import { quantizeGrowth } from '../world/art';
import { useStory } from '../story/useStory';
import StoryDialog from '../story/StoryDialog';
import Sign from '../components/pixel/Sign';
import { openGrowthGuide } from '../components/garden/GrowthGuide';
import MioPortrait from '../story/MioPortrait';
import { STAGE_CHEERS, TUTORIAL, type Line } from '../story/story';
import { sfxGrow, sfxStage } from '../lib/sfx';
import { AnimatePresence, motion } from 'framer-motion';
import { Maximize2, Minimize2, Settings2 } from 'lucide-react';
import { useSessionStore } from '../stores/sessionStore';
import { useStreak, useTreeCalendar, useTreeToday } from '../hooks/useForestData';
import toast from 'react-hot-toast';
import { Lock } from 'lucide-react';
import { MiniTree } from '../components/pixel/PixelTree';
import { SPECIES_INFO, speciesUnlocked } from '../world/world';
import { useCountdown } from '../hooks/useCountdown';
import { useIsMobile } from '../hooks/useIsMobile';
import { abandonSession, beginFocus, endSet, skipBreak } from '../lib/sessionEngine';
import { POINTS_PER_TREE, SESSIONS_PER_SET, VARIANTS, formatClock, getDurations, growthPreview, stageName, variantLabel } from '../lib/forest';
import { Button, Meter, Modal, cx } from '../components/ui';
import PixelTree from '../components/pixel/PixelTree';
import PixelIcon from '../components/pixel/PixelIcon';
import Sprite from '../components/pixel/Sprite';
import { Spiral, Tail, Tape } from '../components/pixel/Decor';
import { drawNavIcon } from '../world/icons';
import VariantPickerModal from '../components/session/VariantPickerModal';
import DayModal from '../components/garden/DayModal';
import type { CardDay } from '../components/pixel/DayCard';
import WorldView from '../world/WorldView';
import { useIsland } from '../world/useIsland';
import { cardTitle } from '../world/cards';
import type { SessionVariant } from '../types';

/**
 * Focus — the game screen. Your island fills the view, Mio wanders it, and a
 * timer panel floats over it. Start a session and the view cuts to the grove:
 * today's tree alone on its chunk of island, growing a little every minute
 * while Mio waters it — and celebrating every new stage.
 */
export default function FocusPage() {
  const phase = useSessionStore(s => s.phase);
  const focusMinutes = useSessionStore(s => s.focusMinutes);
  const deadline = useSessionStore(s => s.deadline);
  const phaseSeconds = useSessionStore(s => s.phaseSeconds);
  const lastResult = useSessionStore(s => s.lastResult);
  const picked = useSessionStore(s => s.species);
  const userId = useAuthStore(s => s.user?.id ?? 'guest');
  const { data: today } = useTreeToday();
  const { data: trees } = useTreeCalendar();
  const left = useCountdown(deadline);
  const mobile = useIsMobile(900);
  const [openDay, setOpenDay] = useState<CardDay | null>(null);
  const [dialog, setDialog] = useState<{ title?: string; lines: Line[]; chapter?: string; outro?: boolean } | null>(null);
  /** Growth of the tutorial's demo tree, or null when there's no tutorial on. */
  const [lesson, setLesson] = useState<number | null>(null);
  const [cheer, setCheer] = useState<{ stage: number; key: number } | null>(null);

  const focusing = phase === 'focus' || phase === 'starting';
  const onBreak = phase === 'break' || phase === 'longBreak';
  const story = useStory(focusing);

  // Live growth: today's progress plus this session's share so far.
  const total = phaseSeconds || focusMinutes * 60;
  const remaining = phase === 'focus' ? left ?? total : total;
  const elapsed = total ? 1 - remaining / total : 0;
  const base = today?.stageProgress ?? today?.stage ?? 0;
  const projected = focusing ? base + growthPreview(focusMinutes) * elapsed : base;
  const teaching = lesson !== null;
  // a cheer belongs to the moment it happened: never carry one from the
  // lesson (or an earlier session) into the next grove
  useEffect(() => {
    if (!teaching && phase !== 'focus') setCheer(null);
  }, [teaching, phase]);
  const growth = quantizeGrowth(teaching ? lesson : Math.min(4, Math.max(0.35, projected)));
  const inGrove = focusing || teaching;
  const { world: island, today: todayDate, sky } = useIsland(null);
  const grove = useMemo(
    () =>
      inGrove
        ? {
            ...buildGrove(
            { date: todayDate, stage: Math.floor(growth), glow: today?.glowLevel ?? 0, sessions: 1, bare: false, species: today?.species ?? picked },
            userId,
            growth
          ),
            sky,
          }
        : null,
    [sky, inGrove, todayDate, growth, today?.glowLevel, today?.species, picked, userId]
  );
  const world = inGrove ? grove : island;
  const insets = inGrove ? { top: mobile ? 100 : 110, bottom: mobile ? 200 : 190 } : mobile ? { top: window.innerHeight <= 720 ? 50 : 92, bottom: 42 } : { right: 452, top: 40 };

  // where the sign, Mio and the top-right keys are, so no island hides behind them
  const avoid = inGrove
    ? mobile
      ? [{ x: 0, y: 0, w: 2000, h: 165 }]
      : [{ x: 0, y: 0, w: 500, h: 160 }, { x: -240, y: 0, w: 240, h: 70 }]
    : mobile
    ? [{ x: 40, y: 0, w: 310, h: 100 }]
    : [{ x: 0, y: 0, w: 345, h: 165 }, { x: 0, y: -175, w: 510, h: 175 }];

  // Each growth step plucks a note; a new stage plays a chord and Mio cheers.
  const lastG = useRef(growth);
  useEffect(() => {
    if (((focusing && phase === 'focus') || teaching) && growth > lastG.current) sfxGrow(growth);
    lastG.current = growth;
  }, [growth, focusing, phase, teaching]);

  // Only the prologue plays by itself (a first visit needs it). Every later
  // chapter waits behind Mio's "!" until you ask: the story is a reward you
  // pull, never a popup over the timer or the break.
  const calm = !focusing && !teaching && !lastResult && phase === 'idle' && !openDay && !dialog;
  useEffect(() => {
    if (!calm || !story.nextUnseen || story.nextUnseen.id !== 'prologue') return;
    const c = story.nextUnseen;
    const id = window.setTimeout(() => setDialog({ title: `Chapter ${c.n} · ${c.title}`, lines: c.lines, chapter: c.id }), 900);
    return () => window.clearTimeout(id);
  }, [calm, story.nextUnseen]);

  const talk = () => {
    const c = story.nextUnseen;
    if (c) setDialog({ title: `Chapter ${c.n} · ${c.title}`, lines: c.lines, chapter: c.id });
    else setDialog({ lines: [story.line] });
  };
  const endLesson = (handOver = false) => {
    story.finishTutorial();
    setLesson(null);
    // Mio's last line hands over Grandma's cheat sheet: the point system
    if (handOver) window.setTimeout(openGrowthGuide, 450);
  };
  const closeDialog = () => {
    if (dialog?.chapter) story.markRead(dialog.chapter);
    // The prologue ends on "focus with me for five seconds": the lesson starts.
    if (dialog?.chapter === 'prologue' && !story.save.tutorialDone) setLesson(LESSON_FROM);
    if (dialog?.outro) endLesson(true);
    setDialog(null);
  };

  const openPlot = (date: string) => {
    const t = date === todayDate && today ? today : trees?.find(x => x.date === date);
    setOpenDay(t ?? { date, stage: 0, glowLevel: 0, totalSessions: 0, sessionsWithTask: 0, isBare: date !== todayDate });
  };

  return (
    <div className={cx('relative', mobile && !focusing ? 'flex flex-col' : '')} style={{ minHeight: 'calc(100dvh - var(--ff-top) - var(--ff-bottom))' }}>
      <WorldView
        world={world}
        label={inGrove ? 'Today’s tree, growing while you focus. Mio is watering it.' : 'Your island. Each tree is a day you focused.'}
        className={cx(mobile && !focusing ? 'h-[clamp(176px,calc(100dvh-var(--ff-top)-var(--ff-bottom)-364px),46dvh)] shrink-0 border-b-[3px] border-ink' : 'absolute inset-0')}
        focus={inGrove ? { date: todayDate, scale: mobile ? 4 : 6 } : null}
        live={phase === 'focus' || teaching}
        insets={insets}
        avoid={avoid}
        interactive={!inGrove}
        companion={inGrove ? 'grove' : 'island'}
        companionAlert={!inGrove && !!story.nextUnseen}
        onCompanion={talk}
        onStageUp={st => {
          if (!inGrove) return;
          sfxStage(st);
          setCheer({ stage: st, key: Date.now() });
        }}
        onSelect={p => p && openPlot(p.date)}
      >
        {teaching ? <LessonTitle /> : <HudTitle focusing={focusing} onBreak={onBreak} projected={projected} />}
        {/* Mio steps out of the corner while she's in the dialogue, and comes back after */}
        <AnimatePresence>
          {!inGrove && !mobile && !dialog && (
            <MioWidget key="mio" line={story.line} hasNews={!!story.nextUnseen} waiting={!!story.waiting} onTalk={talk} progress={base} stage={today?.stage ?? 0} />
          )}
        </AnimatePresence>
        <AnimatePresence>{inGrove && cheer && !dialog && <StageBanner key={cheer.key} stage={cheer.stage} onDone={() => setCheer(null)} />}</AnimatePresence>
      </WorldView>

      <AnimatePresence mode="wait" initial={false}>
        {teaching ? (
          !dialog && (
            <motion.div key="lesson" className="absolute inset-x-0 bottom-0 z-20 p-3 sm:p-6 flex justify-center" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
              <LessonPanel
                onGrow={setLesson}
                onDone={() => setDialog({ lines: TUTORIAL.outro, outro: true })}
                onSkip={() => endLesson()}
              />
            </motion.div>
          )
        ) : focusing ? (
          <motion.div key="session" className="absolute inset-x-0 bottom-0 z-20 p-3 sm:p-6 flex justify-center" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
            <SessionHud remaining={remaining} elapsed={elapsed} projected={projected} />
          </motion.div>
        ) : (
          <motion.div
            key={onBreak ? 'break' : 'timer'}
            className={cx(mobile ? 'relative z-10 px-3 pt-3 -mt-10 pb-[calc(var(--ff-bottom)+16px)]' : 'absolute z-10 top-5 right-5 w-[420px]')}
            initial={{ x: mobile ? 0 : 30, y: mobile ? 30 : 0, opacity: 0 }}
            animate={{ x: 0, y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
          >
            {onBreak ? <BreakPanel /> : <TimerPanel />}
          </motion.div>
        )}
      </AnimatePresence>

      <DayModal day={openDay} onClose={() => setOpenDay(null)} />
      <StoryDialog open={!!dialog} title={dialog?.title} lines={dialog?.lines ?? []} onClose={closeDialog} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// HUD
// ─────────────────────────────────────────────────────────────────────────────
function HudTitle({ focusing, onBreak, projected }: { focusing: boolean; onBreak: boolean; projected: number }) {
  const s = useSessionStore();
  const { focus } = getDurations({ variant: s.variant, customFocus: s.customFocus, customBreak: s.customBreak });
  const after = Math.min(4, Math.floor(projected + (focusing ? 0 : growthPreview(focus))));
  const band = focusing
    ? s.taskText ?? 'No task — every focused minute still counts'
    : onBreak
    ? 'break + water + stretch = good focus'
    : `${focus} min + you = ${cardTitle({ stage: Math.max(1, after), glow: 0 }).full.toLowerCase()}`;
  return (
    // while focusing on a phone, the sign hangs below the top-right buttons
    <Sign
      title={focusing ? 'Focus mode' : onBreak ? 'Break mode' : 'Ready mode'}
      icon={onBreak ? 'cup' : 'timer'}
      tone={focusing ? 'lime' : onBreak ? 'cobalt' : 'paper'}
      className={focusing ? 'max-md:top-[74px]' : 'ff-sign-tight'}
    >
      {band}
    </Sign>
  );
}

/** Mio in the corner: what she's thinking, and a way to talk to her. */
function MioWidget({ line, hasNews, waiting, onTalk, progress, stage }: { line: Line; hasNews: boolean; waiting: boolean; onTalk: () => void; progress: number; stage: number }) {
  const pct = Math.round(Math.min(1, progress / POINTS_PER_TREE) * 100);
  return (
    <motion.div
      className="absolute z-10 bottom-0 left-5 flex items-end gap-0 max-w-[480px]"
      initial={{ y: 16, opacity: 0 }}
      animate={{ y: 0, opacity: 1, transition: { delay: 0.35, duration: 0.25 } }}
      exit={{ y: 16, opacity: 0, transition: { duration: 0.12 } }}
    >
      <button onClick={onTalk} className="shrink-0 relative -mr-1 z-[1]" aria-label="Talk to Mio">
        <MioPortrait face={line.face ?? 'smile'} scale={2} className="drop-shadow-[3px_3px_0_#0D0D14]" />
        {hasNews && <span className="absolute top-1 right-2 w-7 h-7 bg-lime border-[3px] border-ink flex items-center justify-center text-[16px] ff-bob">!</span>}
      </button>
      <div className="ff-panel relative mb-4 min-w-0">
        <Tail bottom={18} />
        <div className="flex items-center justify-between gap-3 px-3 pt-2">
          <span className="ff-chip bg-lime !h-6">
            Mio
          </span>
          <span className="font-mono text-[11px] text-ink-muted whitespace-nowrap">
            today · {stageName(stage).toLowerCase()} · <b className="text-cobalt">{pct}%</b>
          </span>
        </div>
        <p className="px-3 pt-1.5 pb-2 text-[15px] leading-snug">{line.text}</p>
        <div className="px-3 pb-2.5">
          <button onClick={onTalk} className="ff-link">
            {hasNews ? 'She has something to tell you ▸' : 'Talk ▸'}
          </button>
          {waiting && <span className="block mt-1 font-mono text-[11px] text-ink-muted">Next chapter after your next session</span>}
        </div>
      </div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Lesson: "focus with me for five seconds"
// ─────────────────────────────────────────────────────────────────────────────
/** The demo tree goes from a seed to a sapling in five held seconds. */
const LESSON_SECONDS = 5;
const LESSON_FROM = 0.3;
const LESSON_TO = 2;

function LessonTitle() {
  return (
    <Sign title="First seed" icon="sprout" tone="lime">
      attention = water · 5 seconds, sped up
    </Sign>
  );
}

/**
 * Hold to focus: the tree grows only while the button (or Space) is held, and
 * stops the moment you let go or leave the tab: the whole game in one gesture.
 */
function LessonPanel({ onGrow, onDone, onSkip }: { onGrow: (g: number) => void; onDone: () => void; onSkip: () => void }) {
  const [holding, setHolding] = useState(false);
  const [held, setHeld] = useState(0);
  const done = held >= LESSON_SECONDS;
  const finish = useRef(onDone);
  finish.current = onDone;

  // Time only runs while held.
  useEffect(() => {
    if (!holding || done) return;
    let last = performance.now();
    let raf = requestAnimationFrame(function step(now) {
      setHeld(h => Math.min(LESSON_SECONDS, h + (now - last) / 1000));
      last = now;
      raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [holding, done]);

  useEffect(() => onGrow(LESSON_FROM + ((LESSON_TO - LESSON_FROM) * held) / LESSON_SECONDS), [held, onGrow]);

  // Let the last celebration play out, then Mio explains.
  useEffect(() => {
    if (!done) return;
    setHolding(false);
    const id = window.setTimeout(() => finish.current(), 1800);
    return () => window.clearTimeout(id);
  }, [done]);

  // Space works like the button; looking away lets go.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== ' ') return;
      e.preventDefault(); // repeats too, or they scroll the page and press buttons
      if (!e.repeat) setHolding(true);
    };
    const up = (e: KeyboardEvent) => e.key === ' ' && setHolding(false);
    const away = () => setHolding(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', away);
    document.addEventListener('visibilitychange', away);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', away);
      document.removeEventListener('visibilitychange', away);
    };
  }, []);

  const line = done ? TUTORIAL.outro[0] : holding ? TUTORIAL.growing : held > 0 ? TUTORIAL.paused : TUTORIAL.hint;
  const pct = held / LESSON_SECONDS;
  return (
    <div className="w-full max-w-[600px] ff-panel relative !shadow-hard-lg">
      <Tape />
      <div className="flex items-end gap-3 px-4 pt-3">
        <MioPortrait face={line.face ?? 'smile'} scale={1} talking={holding} />
        <p className="flex-1 pb-1 text-[16px] sm:text-[17px] leading-snug" aria-live="polite">
          {line.text}
        </p>
      </div>
      <div className="p-4 pt-3">
        <button
          type="button"
          disabled={done}
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setHolding(true);
          }}
          onPointerUp={() => setHolding(false)}
          onPointerCancel={() => setHolding(false)}
          onContextMenu={e => e.preventDefault()}
          className={cx(
            'relative w-full h-16 border-[3px] border-ink overflow-hidden select-none touch-none shadow-hard transition-transform',
            holding ? 'translate-x-[2px] translate-y-[2px] !shadow-hard-sm' : '',
            done ? 'bg-lime' : 'bg-paper-2'
          )}
          aria-label="Hold to focus"
        >
          <span className="absolute inset-y-0 left-0 bg-lime" style={{ width: `${pct * 100}%` }} aria-hidden />
          <span className="relative flex items-center justify-center gap-3 text-[20px] sm:text-[22px]">
            {done ? 'Sapling! You can let go' : holding ? `Focusing… ${(LESSON_SECONDS - held).toFixed(1)}s` : held > 0 ? 'Hold again to keep growing' : 'Press and hold to focus'}
          </span>
        </button>
        <div className="flex items-center justify-between mt-2.5">
          <span className="font-mono text-[11px] text-ink-muted">or hold Space</span>
          <button onClick={onSkip} className="ff-link !text-ink-muted">
            Skip tutorial
          </button>
        </div>
      </div>
    </div>
  );
}


/**
 * Mio's reaction when today's tree reaches a new stage mid-session. The big
 * moment itself (the pillar of light spelling the stage) is drawn in-world by
 * pixelfx; this is just her voice beside it.
 */
function StageBanner({ stage, onDone }: { stage: number; onDone: () => void }) {
  const cheer = STAGE_CHEERS[stage];
  useEffect(() => {
    const id = window.setTimeout(onDone, 4200);
    return () => window.clearTimeout(id);
  }, [onDone]);
  if (!cheer) return null;
  return (
    <motion.div
      className="absolute z-20 right-3 sm:right-auto sm:left-[calc(50%+150px)] top-[30%] pointer-events-none flex items-end gap-2"
      initial={{ x: 20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ type: 'spring', stiffness: 500, damping: 26, delay: 0.5 }}
      role="status"
    >
      <MioPortrait face={cheer.face ?? 'joy'} scale={2} className="drop-shadow-[3px_3px_0_#0D0D14]" />
      <div className="ff-panel relative px-3 py-2 mb-3 max-w-[240px]">
        <Tail bottom={12} />
        <div className="ff-label text-cobalt mb-1">
          {stageName(stage)}!
        </div>
        <div className="text-[15px] leading-snug">{cheer.text}</div>
      </div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Idle: the timer panel
// ─────────────────────────────────────────────────────────────────────────────
const QUICK: SessionVariant[] = ['sprint', 'classic', 'deep_work', 'flow'];
const TASK_MAX = 120;

function TimerPanel() {
  const s = useSessionStore();
  const mobile = useIsMobile();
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
    // phones: length, task and start come first; the tree picker follows
    <section className="ff-panel ff-booklet max-md:flex max-md:flex-col" aria-label="Timer">
      <Spiral />
      <div className="flex items-center justify-between px-4 pt-5 md:pt-6">
        <span className="ff-label">Timer</span>
        <DateTab />
      </div>
      <div className="grid grid-cols-5 gap-1.5 md:gap-2 px-4 mt-2 md:mt-2.5" role="radiogroup" aria-label="Session length">
        {QUICK.map(id => {
          const v = VARIANTS.find(x => x.id === id)!;
          const active = s.variant === id;
          return (
            <button
              key={id}
              role="radio"
              aria-checked={active}
              onClick={() => pick(id)}
              title={`${v.label} · ${v.tagline}`}
              className={cx('border-[3px] border-ink py-1 md:py-2 text-center transition-[transform,box-shadow]', active ? 'bg-cobalt text-paper shadow-hard-sm -translate-x-px -translate-y-px' : 'bg-paper hover:bg-lime-light')}
            >
              <div className="ff-num text-[24px]">{v.focus}</div>
              <div className="font-mono text-[11px] font-bold uppercase tracking-[0.06em] mt-1 opacity-80">{mobile && id === 'deep_work' ? 'Deep' : v.label}</div>
            </button>
          );
        })}
        <button
          onClick={() => setSettingsOpen(true)}
          aria-label="Custom length and timer settings"
          className={cx('border-[3px] border-ink inline-flex flex-col items-center justify-center gap-1', s.variant === 'custom' ? 'bg-cobalt text-paper' : 'bg-paper hover:bg-lime-light')}
        >
          {s.variant === 'custom' ? <span className="ff-num text-[24px]">{s.customFocus}</span> : <Settings2 size={20} />}
          <span className="font-mono text-[11px] font-bold uppercase">Custom</span>
        </button>
      </div>

      <div className="text-center mt-3 md:mt-4 mx-4 py-2.5 md:py-4 ff-grid border-[3px] border-ink text-paper">
        <div className="ff-num text-[56px] md:text-[76px] [text-shadow:4px_4px_0_#0D0D14]">{formatClock(focus * 60)}</div>
        <div className="font-mono text-[11px] font-bold mt-1 md:mt-2 text-lime-light">
          {variantLabel(s.variant).toUpperCase()} · {shortBreak}m BREAK · {longBreak}m AFTER {SESSIONS_PER_SET}
        </div>
        <SetDots done={s.completedInSet} className="mt-1.5 md:mt-2.5 justify-center" />
      </div>

      <SpeciesPicker />

      <form
        className="px-4 pb-1 md:pb-4 pt-3 max-md:flex max-md:flex-col"
        onSubmit={e => {
          e.preventDefault();
          start();
        }}
      >
        <label htmlFor="task" className="ff-label max-md:sr-only">
          What are you working on? <span className="normal-case tracking-normal font-normal text-ink-muted">— optional</span>
        </label>
        <div className="relative md:mt-2">
          <input id="task" className="ff-input pr-16 max-md:!h-11" placeholder={mobile ? 'What are you working on?' : 'e.g. Finish chapter 4 notes'} value={task} maxLength={TASK_MAX} onChange={e => setTask(e.target.value)} />
          {task && <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-ink-muted">{task.length}/{TASK_MAX}</span>}
        </div>
        <p className="max-md:order-last text-[14px] mt-2.5 md:mt-2 flex items-start gap-1.5 text-ink-soft leading-snug">
          <PixelIcon name="sparkle" scale={1} className="text-cobalt shrink-0 mt-1" />
          <span>
            {s.carryForwardTask && task === s.carryForwardTask ? 'Carried over from last time. ' : ''}
            Finish it and your tree <b className="font-normal text-cobalt">blooms</b>.{' '}
            <button type="button" onClick={openGrowthGuide} className="ff-link !text-[13px] whitespace-nowrap">
              How growing works ?
            </button>
          </span>
        </p>
        <Button type="submit" size="lg" block loading={starting} className="mt-3 md:mt-4" icon={<PixelIcon name="play" scale={2} />}>
          Plant &amp; focus
        </Button>
      </form>

      <VariantPickerModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </section>
  );
}

/** Pick the tree to plant today. Rarer species unlock with days grown and streaks. */
function SpeciesPicker() {
  const picked = useSessionStore(s => s.species);
  const set = useSessionStore(s => s.set);
  const { data: today } = useTreeToday();
  const { data: trees } = useTreeCalendar();
  const { data: streak } = useStreak();
  const progress = { grownDays: (trees ?? []).filter(t => t.totalSessions > 0).length, bestStreak: streak?.longestStreak ?? 0 };
  // The first session that grows today's tree fixes its species.
  const planted = today && today.totalSessions > 0 && today.species ? today.species : null;
  const shown = planted ?? picked;
  const info = SPECIES_INFO.find(x => x.id === shown);

  return (
    <div className="px-4 pt-3 pb-4 md:pt-4 md:pb-0 max-md:order-last">
      <div className="flex items-center justify-between">
        <span className="ff-label">{planted ? 'Planted today' : 'Plant'}</span>
        <span className="text-[13px] text-ink-muted">
          {info?.name}
        </span>
      </div>
      <div className="grid grid-cols-5 gap-2 mt-2" role="radiogroup" aria-label="Tree species">
        {SPECIES_INFO.map(sp => {
          const open = speciesUnlocked(sp, progress);
          const active = shown === sp.id;
          const disabled = !!planted && !active;
          return (
            <button
              key={sp.id}
              role="radio"
              aria-checked={active}
              aria-label={`${sp.name}${open ? '' : ` — locked. ${sp.unlock}`}`}
              title={open ? sp.name : sp.unlock}
              disabled={disabled}
              onClick={() => {
                if (planted) return;
                if (!open) return void toast(sp.unlock, { icon: '🔒' });
                set({ species: sp.id });
              }}
              className={cx(
                'relative h-[64px] border-[3px] border-ink flex flex-col items-center justify-end pb-1 transition-[transform,box-shadow]',
                active ? 'bg-lime shadow-hard-sm -translate-x-px -translate-y-px' : open ? 'bg-paper hover:bg-lime-light' : 'bg-paper-2',
                disabled && 'opacity-40'
              )}
            >
              <span className={cx(!open && 'opacity-30 grayscale')}>
                <MiniTree stage={4} species={sp.id} />
              </span>
              {!open && (
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="bg-ink text-paper p-1">
                    <Lock size={12} strokeWidth={3} />
                  </span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      {planted && <p className="text-[13px] text-ink-muted mt-1.5">Every session today grows this {info?.name.toLowerCase()}. Pick again tomorrow.</p>}
    </div>
  );
}

/** The booklet's page tab: today's date, like a planner. */
function DateTab() {
  const d = new Date();
  const label = `${d.toLocaleDateString('en', { weekday: 'short' })} · ${d.toLocaleDateString('en', { month: 'short', day: 'numeric' })}`;
  return (
    <span className="flex items-center gap-1.5 ff-label text-ink-muted">
      <Sprite buf={drawNavIcon('cal')} scale={1} />
      {label}
    </span>
  );
}

function SetDots({ done, className, light }: { done: number; className?: string; light?: boolean }) {
  return (
    <div className={cx('flex items-center gap-1.5', className)} aria-label={`${done} of ${SESSIONS_PER_SET} sessions in this set`}>
      {Array.from({ length: SESSIONS_PER_SET }, (_, i) => (
        <span key={i} className={cx('w-3 h-3 border-2', light ? 'border-ink' : 'border-lime-light', i < done ? (light ? 'bg-ink' : 'bg-lime') : '')} />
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
    <section className="ff-panel ff-booklet" aria-label="Break">
      <Spiral />
      <div className="flex items-center justify-between px-4 pt-6">
        <span className="ff-label">{long ? 'Long break' : 'Short break'}</span>
        <DateTab />
      </div>
      <div className="text-center mt-3 mx-4 py-5 bg-lime border-[3px] border-ink">
        <div className="ff-num text-[64px] sm:text-[76px] text-ink">{formatClock(left ?? 0)}</div>
        <SetDots done={long ? SESSIONS_PER_SET : s.completedInSet} className="mt-3 justify-center" light />
      </div>
      <div className="px-4 pb-4 pt-4">
        <p className="text-[16px]">Stretch, drink some water, look at something far away.</p>
        <p className="text-[14px] text-ink-muted mt-1.5">
          Up next: {variantLabel(s.variant)}, {focus} min{s.carryForwardTask ? ` · “${s.carryForwardTask}”` : ''}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 mt-5">
          <Button size="lg" onClick={skipBreak} className="flex-1">
            {long ? 'Finish set' : 'Skip break'}
          </Button>
          {!long && (
            <Button size="lg" variant="secondary" onClick={endSet} className="flex-1">
              Stop after
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// During a session: countdown + "tree loading…"
// ─────────────────────────────────────────────────────────────────────────────
function SessionHud({ remaining, elapsed, projected }: { remaining: number; elapsed: number; projected: number }) {
  const s = useSessionStore();
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);
  const [fullscreen, setFullscreen] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  // iPhone Safari has no full screen for pages: don't offer a button that does nothing
  const canFullscreen = typeof document.documentElement.requestFullscreen === 'function';
  const total = s.phaseSeconds || s.focusMinutes * 60;
  const pct = Math.round(elapsed * 100);
  const doneMin = Math.floor((elapsed * total) / 60);
  const stage = Math.min(4, Math.floor(projected));

  return (
    <>
      <div className="fixed top-3 right-3 sm:top-5 sm:right-5 z-30 flex gap-2">
        <LofiKey compact />
        {canFullscreen && (
          <button onClick={toggleFullscreen} className="ff-btn ff-btn-secondary ff-btn-sm w-10 !px-0" aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}>
            {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        )}
        <Button size="sm" variant="secondary" onClick={() => setConfirmGiveUp(true)} disabled={s.phase !== 'focus'}>
          Give up
        </Button>
      </div>

      <section className="ff-panel ff-booklet w-full max-w-[560px]" aria-label="Focus session">
        <Spiral />
        <div className="flex items-end justify-between gap-4 px-4 pt-6 pb-2">
          <div>
            <div className="ff-label text-ink-muted">
              {variantLabel(s.variant)} · {s.focusMinutes} min
            </div>
            <div className="ff-num text-[64px] sm:text-[84px] mt-1" aria-live="off">
              {s.phase === 'starting' ? formatClock(total) : formatClock(remaining)}
            </div>
          </div>
          <div className="text-right pb-2">
            <div className="ff-label text-ink-muted">Growing</div>
            <div className="text-[22px] mt-1.5 text-cobalt">{stageName(stage)}</div>
            <SetDots done={s.completedInSet} className="mt-2 justify-end" light />
          </div>
        </div>
        <div className="ff-band border-t-[3px] flex items-center gap-3 px-4 py-2.5 text-[16px]">
          <span className="whitespace-nowrap text-ink tabular-nums">{doneMin} of {Math.round(total / 60)} min</span>
          <Meter value={elapsed} segments={16} className="flex-1 !p-[2px] !border-2 [&>span]:!w-auto [&>span]:flex-1 [&>span]:!h-3" label="Session progress" />
          <span className="ff-num text-cobalt w-12 text-right">{pct}%</span>
        </div>
      </section>

      <Modal open={confirmGiveUp} onClose={() => setConfirmGiveUp(false)} width={440} icon="wilt" eyebrow="Give up" title="Stop this session?">
        <div className="flex gap-4 items-center">
          <PixelTree stage={stage} growth={Math.max(0.35, projected)} scale={1} animated={false} />
          <p className="text-[16px] text-ink-soft">This session won’t count. Today’s tree keeps everything it already earned.</p>
        </div>
        <div className="flex flex-col sm:flex-row-reverse sm:justify-start gap-3 mt-6">
          <Button onClick={() => setConfirmGiveUp(false)} data-autofocus>
            Keep focusing
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setConfirmGiveUp(false);
              void abandonSession('user');
            }}
          >
            Give up
          </Button>
        </div>
      </Modal>
    </>
  );
}
