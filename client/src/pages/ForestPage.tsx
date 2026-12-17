import { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, LocateFixed, Minus, Plus, Scan } from 'lucide-react';
import { useSessionHistory, useStatsSummary, useTreeCalendar, useTreeToday } from '../hooks/useForestData';
import { useIsMobile } from '../hooks/useIsMobile';
import { addDays, formatMinutes, monthName, parseDateStr, shortDate, timeOf, toDateStr, todayStr, variantLabel } from '../lib/forest';
import { Button, Segmented, Skeleton, Stat, cx } from '../components/ui';
import DayModal from '../components/garden/DayModal';
import type { CardDay } from '../components/pixel/DayCard';
import WorldView from '../world/WorldView';
import type { WorldRenderer } from '../world/renderer';
import { useIsland } from '../world/useIsland';
import { useMyIsland } from '../hooks/useForestData';
import { useBuildTools, useBuilder } from '../world/useBuilder';
import type { Editor } from '../world/renderer';
import { BuildPanel, CarryBar, IslandCard } from '../components/island/BuildPanel';
import type { DailyTree } from '../types';
import { Lock } from 'lucide-react';
import { useStory } from '../story/useStory';
import StoryDialog from '../story/StoryDialog';
import Sign from '../components/pixel/Sign';
import MioPortrait from '../story/MioPortrait';
import { BOOKS, CHAPTERS, CHAPTER_GIFTS, LETTERS, pagesFound, type Chapter, type Line } from '../story/story';
import { ISLETS, ISLET_LORE, lifeOf } from '../world/islets';
import { emptyLayout, expansionsOf } from '../../../src/shared/island';
import Sprite from '../components/pixel/Sprite';
import { Awning, Clip, Tail } from '../components/pixel/Decor';
import { drawNavIcon, type NavIconName } from '../world/icons';

/**
 * Forest — your whole island to explore: drag to pan, scroll or pinch to
 * zoom, tap any tree for its day card. A side log keeps the landmarks you've
 * unlocked, the month at a glance and every session.
 */
type Tab = 'island' | 'story' | 'month' | 'log';

const TAB_ICON: Record<string, NavIconName> = { island: 'forest', story: 'book', month: 'cal', log: 'scroll' };

export default function ForestPage() {
  const { data: mine } = useMyIsland();
  const build = useBuilder(mine);
  const [building, setBuilding] = useState(false);
  const { world, isLoading, today } = useIsland(null, build.working);
  const tools = useBuildTools(world, build);
  const editor: Editor | null = useMemo(
    () => (building ? { carry: build.carry, canPlace: tools.canPlace, onPick: build.setCarry, onDrop: tools.drop } : null),
    [building, build.carry, build.setCarry, tools.canPlace, tools.drop]
  );
  const stopBuilding = () => {
    build.setCarry(null);
    setBuilding(false);
    renderer.current?.fitAll();
  };
  const { data: trees } = useTreeCalendar();
  const { data: todayTree } = useTreeToday();
  const mobile = useIsMobile(1000);
  const [openDay, setOpenDay] = useState<CardDay | null>(null);
  const [tab, setTab] = useState<Tab>('island');
  const renderer = useRef<WorldRenderer | null>(null);
  const story = useStory();
  const [dialog, setDialog] = useState<{ title?: string; lines: Line[]; chapter?: string } | null>(null);
  const play = (c: Chapter) => setDialog({ title: `Chapter ${c.n} · ${c.title}`, lines: c.lines, chapter: c.id });
  const talk = () => (story.nextUnseen ? play(story.nextUnseen) : setDialog({ lines: [story.line] }));

  const byDate = useMemo(() => new Map((trees ?? []).map(t => [t.date, t])), [trees]);
  const grown = (trees ?? []).filter(t => t.totalSessions > 0);
  // land comes from trees and the rings bought with leaves, nothing else
  const rings = expansionsOf(mine?.layout ?? emptyLayout());
  const rested = (trees ?? []).filter(t => t.isBare && t.date !== today).length;
  const blooms = grown.filter(t => t.glowLevel >= 3).length;

  const open = (date: string) => {
    if (date > today) return;
    const t = date === today && todayTree ? todayTree : byDate.get(date);
    setOpenDay(t ?? { date, stage: 0, glowLevel: 0, totalSessions: 0, sessionsWithTask: 0, isBare: date !== today });
  };

  return (
    <div className={cx('relative', mobile ? 'flex flex-col' : '')} style={{ minHeight: 'calc(100dvh - var(--ff-top) - var(--ff-bottom))' }}>
      <WorldView
        world={world}
        label={`Your island: ${grown.length} days grown.`}
        className={mobile ? 'h-[62dvh] shrink-0 border-b-[3px] border-ink' : 'absolute inset-0'}
        selected={building ? null : openDay?.date ?? null}
        onSelect={p => !building && p && open(p.date)}
        editor={editor}
        avoid={mobile ? [{ x: 50, y: 0, w: 290, h: 100 }, { x: -60, y: -230, w: 60, h: 230 }] : [{ x: 0, y: 0, w: 450, h: 165 }, { x: 0, y: -110, w: 320, h: 110 }, { x: -510, y: -265, w: 70, h: 265 }]}
        insets={mobile ? { top: 100 } : { right: 440, top: 60 }}
        onReady={r => (renderer.current = r)}
        companion={building ? null : 'island'}
        companionAlert={!!story.nextUnseen}
        onCompanion={talk}
      >
        <Sign title={building ? 'Build mode' : 'My forest'} icon={building ? 'hammer' : 'forest'} tone={building ? 'cobalt' : 'lime'}>
          {building
            ? 'drag to move · tap a tile to set down'
            : rings
              ? `${grown.length} days grown + ${rings} ring${rings === 1 ? '' : 's'} of land`
              : `${grown.length} days grown`}
        </Sign>

        <div className={cx('absolute z-10 flex flex-col gap-2', mobile ? 'right-3 bottom-3' : 'bottom-14 right-[460px]')}>
          <MapButton label="Zoom in" onClick={() => renderer.current?.zoomBy(1)}>
            <Plus size={18} strokeWidth={3} />
          </MapButton>
          <MapButton label="Zoom out" onClick={() => renderer.current?.zoomBy(-1)}>
            <Minus size={18} strokeWidth={3} />
          </MapButton>
          <MapButton label="Whole island" onClick={() => renderer.current?.fitAll()}>
            <Scan size={18} strokeWidth={2.5} />
          </MapButton>
          <MapButton label="Today's plot" onClick={() => renderer.current?.focusOn(today, 5)}>
            <LocateFixed size={18} strokeWidth={2.5} />
          </MapButton>
        </div>
        {!mobile && !building && (
          <div className="absolute z-10 bottom-14 left-5 ff-widget px-3 py-2 shadow-hard text-[15px] pointer-events-none">
            drag · scroll to zoom · tap a tree
          </div>
        )}
        {building && build.carry && (
          <div className={cx('absolute z-20 inset-x-0 flex justify-center px-3 pointer-events-none', mobile ? 'bottom-3' : 'bottom-14 pr-[440px]')}>
            <CarryBar carry={build.carry} busy={build.busy} onStore={tools.store} onSell={uid => void tools.sell(uid)} onCancel={() => build.setCarry(null)} />
          </div>
        )}
      </WorldView>

      <aside className={cx(mobile ? cx('relative z-10 px-3 -mt-6 pb-[calc(var(--ff-bottom)+16px)]', building ? 'pt-12' : 'pt-10') : cx('absolute z-10 right-5 bottom-14 w-[420px] flex flex-col', building ? 'top-12' : 'top-11'))}>
        <section className={cx('ff-panel relative flex flex-col', !mobile && 'max-h-full min-h-0')}>
          {building ? <Awning /> : <Clip />}
          {building ? (
            <div className="px-4 pt-3 pb-3 border-b-[3px] border-ink flex items-center justify-between gap-3">
              <span className="flex items-center gap-2.5">
                <Sprite buf={drawNavIcon('leaf')} scale={2} className="-my-1" />
                <span className="ff-h2">Shop</span>
              </span>
              <span className="ff-label text-ink-muted">spend leaves · build</span>
            </div>
          ) : (
          <div className="px-4 pt-3 pb-3 border-b-[3px] border-ink flex items-center justify-between gap-3">
            <Segmented
              layoutId="forest-tab"
              size="sm"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'island', label: 'Island' },
                { value: 'story', label: story.nextUnseen ? 'Story •' : 'Story' },
                { value: 'month', label: 'Month' },
                { value: 'log', label: 'Log' },
              ]}
            />
            <Sprite buf={drawNavIcon(TAB_ICON[tab])} scale={2} className="-my-1" />
          </div>
          )}
          <div className="overflow-y-auto ff-scroll min-h-0 p-4">
            {building ? (
              <BuildPanel mine={mine} layout={build.layout} busy={build.busy} onBuy={id => void tools.buy(id).then(() => mobile && window.scrollTo({ top: 0, behavior: 'smooth' }))} onPlace={build.setCarry} onExpand={() => void tools.expand()} onDone={stopBuilding} />
            ) : isLoading ? (
              <Skeleton className="h-64" />
            ) : tab === 'island' ? (
              <IslandTab mine={mine} grown={grown.length} blooms={blooms} rested={rested} onBuild={() => {
                  setBuilding(true);
                  if (mobile) window.scrollTo({ top: 0, behavior: 'smooth' }); // the island, not the shop
                  renderer.current?.lookAt(0, 1, mobile ? 3 : 4);
                }} />
            ) : tab === 'story' ? (
              <StoryTab story={story} onPlay={play} />
            ) : tab === 'month' ? (
              <MonthTab byDate={byDate} today={today} onOpen={open} />
            ) : (
              <SessionLog />
            )}
          </div>
        </section>
      </aside>

      <DayModal day={openDay} onClose={() => setOpenDay(null)} />
      <StoryDialog
        open={!!dialog}
        title={dialog?.title}
        lines={dialog?.lines ?? []}
        onClose={() => {
          if (dialog?.chapter) story.markRead(dialog.chapter);
          setDialog(null);
        }}
      />
    </div>
  );
}

// ── Story: chapters unlocked so far, replayable; the next ones as goals ─────────
function StoryTab({ story, onPlay }: { story: ReturnType<typeof useStory>; onPlay: (c: Chapter) => void }) {
  return (
    <div>
      <div className="flex items-end gap-3 mb-4">
        <MioPortrait face={story.line.face ?? 'smile'} scale={1} />
        <div className="ff-panel-flat relative ml-3 px-3 py-2 text-[14px] leading-snug flex-1">
          <Tail bottom={8} />
          {story.line.text}
        </div>
      </div>
      <StoryExtras seen={story.save.seen} grown={story.progress.grownDays} />
      <ol className="space-y-2">
        {CHAPTERS.map(c => {
          const state = story.stateOf(c);
          const open = state === 'read' || state === 'ready';
          const isNew = state === 'ready';
          const book = BOOKS.find(b => b.from === c.n);
          return (
            <li key={c.id}>
              {book && (
                <div className={cx('flex items-center gap-2 mb-2', c.n > 0 && 'mt-4')}>
                  <span className="ff-chip bg-ink text-paper !h-6">Book {book.roman}</span>
                  <span className="font-dot text-[18px] leading-none">{book.title}</span>
                  <span className="flex-1 border-t-2 border-dashed border-ink/30" />
                </div>
              )}
              <button
                disabled={!open}
                onClick={() => onPlay(c)}
                className={cx('w-full text-left flex items-center gap-3 border-[3px] border-ink px-3 py-2 transition-transform', open ? 'bg-white/60 hover:-translate-y-px hover:bg-lime-light' : 'bg-paper-2 opacity-70 cursor-default')}
              >
                <span className={cx('w-10 h-10 shrink-0 border-2 border-ink flex items-center justify-center text-[22px]', open ? 'bg-lime' : 'bg-paper-3 text-ink-muted')}>{open ? c.n : '?'}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">Chapter {c.n}</span>
                  <span className="block text-[17px] leading-tight truncate">{open ? c.title : '???'}</span>
                  {state === 'after-session' && <span className="block text-[12px] text-cobalt">Goal reached · finish a focus session to hear it</span>}
                  {state === 'locked' && <span className="block text-[12px] text-ink-muted">{c.unlock}</span>}
                </span>
                {CHAPTER_GIFTS[c.id] && state !== 'read' && (
                  <span className="ff-chip !h-6 shrink-0" title="What reading it gives">
                    +{CHAPTER_GIFTS[c.id].leaves}
                    {CHAPTER_GIFTS[c.id].keepsake && ' · gift'}
                  </span>
                )}
                {isNew ? <span className="ff-chip bg-lime !h-6 ff-bob">New</span> : open ? <span className="font-mono text-[11px] text-cobalt">Replay ▸</span> : <Lock size={14} />}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The world around the chapters: the sky waking, the twelve pages, the letters. */
function StoryExtras({ seen, grown }: { seen: string[]; grown: number }) {
  const [open, setOpen] = useState<'sky' | 'mail' | null>(null);
  const awake = ISLETS.filter(s => lifeOf(s, seen.length) > 0);
  const letters = LETTERS.filter(l => l.days <= grown);
  const pages = pagesFound(seen);
  return (
    <div className="mb-4 space-y-2">
      <div className="grid grid-cols-3 gap-2">
        <button type="button" onClick={() => setOpen(open === 'sky' ? null : 'sky')} className={cx('border-[3px] border-ink px-2 py-2 text-left', open === 'sky' ? 'bg-lime' : 'bg-white/60 hover:bg-lime-light')}>
          <span className="block ff-label">Sky</span>
          <span className="ff-num text-[20px] text-cobalt">{awake.length}</span>
          <span className="text-[13px] text-ink-muted"> / {ISLETS.length} awake</span>
        </button>
        <div className="border-[3px] border-ink bg-white/60 px-2 py-2">
          <span className="block ff-label">Pages</span>
          <span className="ff-num text-[20px] text-cobalt">{pages}</span>
          <span className="text-[13px] text-ink-muted"> / 12 found</span>
        </div>
        <button type="button" onClick={() => setOpen(open === 'mail' ? null : 'mail')} className={cx('border-[3px] border-ink px-2 py-2 text-left', open === 'mail' ? 'bg-lime' : 'bg-white/60 hover:bg-lime-light')}>
          <span className="block ff-label">Mailbox</span>
          <span className="ff-num text-[20px] text-cobalt">{letters.length}</span>
          <span className="text-[13px] text-ink-muted"> letters</span>
        </button>
      </div>
      {open === 'sky' && (
        <ul className="border-[3px] border-ink bg-paper-2 p-3 space-y-2 max-h-[260px] overflow-y-auto ff-scroll">
          {awake.length === 0 && <li className="text-[14px] text-ink-muted">Every island out there is still grey. The story wakes them.</li>}
          {awake.map(s => (
            <li key={s.id} className="text-[14px] leading-snug">
              <b className="font-normal text-cobalt">{ISLET_LORE[s.id]?.[0] ?? s.id}</b> · {ISLET_LORE[s.id]?.[1]}
            </li>
          ))}
        </ul>
      )}
      {open === 'mail' && (
        <ul className="border-[3px] border-ink bg-paper-2 p-3 space-y-3 max-h-[300px] overflow-y-auto ff-scroll">
          {letters.length === 0 && <li className="text-[14px] text-ink-muted">Nothing yet. Letters start arriving after a dozen days grown.</li>}
          {[...letters].reverse().map(l => (
            <li key={l.id}>
              <div className="ff-label text-cobalt">{l.from} · day {l.days}</div>
              <p className="text-[15px] leading-snug mt-1">{l.text}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MapButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className="ff-btn ff-btn-secondary w-11 h-11">
      {children}
    </button>
  );
}

// ── Island: score, leaves, the way into build mode, and the numbers ─────────
function IslandTab({ mine, grown, blooms, rested, onBuild }: { mine: ReturnType<typeof useMyIsland>['data']; grown: number; blooms: number; rested: number; onBuild: () => void }) {
  const { data } = useStatsSummary();
  return (
    <div>
      <IslandCard mine={mine} onBuild={onBuild} />
      <div className="grid grid-cols-3 gap-3 mt-5">
        <Stat label="Days grown" value={grown} tone="cobalt" />
        <Stat label="Blooms" value={blooms} />
        <Stat label="Rest days" value={rested} />
      </div>
      {data && (
        <p className="font-mono text-[11px] text-ink-muted mt-3 leading-relaxed">
          {formatMinutes(data.totalMinutes)} focused · {data.sessions} sessions · {Math.round(data.taskCompletionRate * 100)}% of tasks finished
        </p>
      )}
    </div>
  );
}

// ── Month at a glance ────────────────────────────────────────────────────────
function MonthTab({ byDate, today, onOpen }: { byDate: Map<string, DailyTree>; today: string; onOpen: (date: string) => void }) {
  const [anchor, setAnchor] = useState(today);
  const d = parseDateStr(anchor);
  const first = toDateStr(new Date(d.getFullYear(), d.getMonth(), 1));
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const lead = (parseDateStr(first).getDay() + 6) % 7;
  const step = (dir: -1 | 1) => setAnchor(toDateStr(new Date(d.getFullYear(), d.getMonth() + dir, 1)));
  const atPresent = toDateStr(new Date(d.getFullYear(), d.getMonth() + 1, 0)) >= today;
  const inMonth = [...byDate.values()].filter(t => t.date.startsWith(first.slice(0, 7)));

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <button onClick={() => step(-1)} className="ff-btn ff-btn-ghost w-9 h-9" aria-label="Previous month">
          <ChevronLeft size={18} />
        </button>
        <div className="text-[20px]">
          {monthName(d.getMonth(), true)} {d.getFullYear()}
        </div>
        <button onClick={() => step(1)} disabled={atPresent} className="ff-btn ff-btn-ghost w-9 h-9" aria-label="Next month">
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 mb-1.5">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => (
          <span key={i} className="text-center font-mono text-[11px] font-bold text-ink-muted">
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => (
          <span key={`l${i}`} />
        ))}
        {Array.from({ length: last }, (_, i) => {
          const date = addDays(first, i);
          const t = byDate.get(date);
          const future = date > today;
          const grownDay = !!t && t.totalSessions > 0;
          const bloom = grownDay && t!.glowLevel >= 3;
          const wilt = !!t && t.isBare && date !== today;
          const bg = future ? 'bg-transparent border-dashed !border-paper-4' : bloom ? 'bg-cobalt text-paper' : grownDay ? ['bg-lime-light', 'bg-lime-light', 'bg-lime', 'bg-lime', 'bg-lime-deep text-paper'][t!.stage] : wilt ? 'bg-paper-3' : 'bg-paper';
          return (
            <button
              key={date}
              onClick={() => onOpen(date)}
              disabled={future}
              aria-label={`${shortDate(date)}${grownDay ? `, stage ${t!.stage}` : wilt ? ', rest day' : ''}`}
              className={cx('relative aspect-square border-2 border-ink text-[13px] flex items-center justify-center hover:-translate-y-px transition-transform', bg, date === today && 'shadow-[3px_3px_0_0_#2244F2]')}
            >
              {i + 1}
              {wilt && <span className="absolute inset-0 flex items-center justify-center text-ink/40 text-[20px] leading-none">×</span>}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-3 font-mono text-[11px] text-ink-muted">
        <Legend cls="bg-lime-light" label="Sprout" />
        <Legend cls="bg-lime" label="Tree" />
        <Legend cls="bg-lime-deep" label="Full" />
        <Legend cls="bg-cobalt" label="Bloom" />
        <Legend cls="bg-paper-3" label="Rest day" />
      </div>
      <div className="grid grid-cols-3 gap-3 mt-5 pt-4 border-t-[3px] border-ink">
        <Stat label="Days" value={inMonth.filter(t => t.totalSessions > 0).length} tone="cobalt" />
        <Stat label="Sessions" value={inMonth.reduce((n, t) => n + t.totalSessions, 0)} />
        <Stat label="Full" value={inMonth.filter(t => t.stage >= 4).length} />
      </div>
    </div>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cx('w-3 h-3 border-2 border-ink', cls)} />
      {label}
    </span>
  );
}

// ── Session log ──────────────────────────────────────────────────────────────
function SessionLog() {
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useSessionHistory(15);
  const sessions = data?.pages.flatMap(p => p.sessions) ?? [];
  if (isLoading) return <Skeleton className="h-40" />;
  if (sessions.length === 0) return <p className="text-[15px] text-ink-muted">No sessions yet — your first one starts on the Focus tab.</p>;
  return (
    <div>
      <ul className="border-[3px] border-ink divide-y-2 divide-ink bg-white/60">
        {sessions.map(s => (
          <li key={s.id} className="flex items-center gap-2.5 px-2.5 py-2">
            <span className="font-mono text-[11px] text-ink-muted w-[72px] shrink-0 leading-tight">
              {shortDate(todayStr() === toDateStr(new Date(s.createdAt)) ? todayStr() : toDateStr(new Date(s.createdAt)))}
              <br />
              {timeOf(s.createdAt)}
            </span>
            <span className="flex-1 min-w-0 truncate text-[15px]">{s.taskText || variantLabel(s.variant)}</span>
            <span className="font-mono text-[11px] shrink-0">{s.focusMinutes}m</span>
            <span className={cx('ff-chip shrink-0 w-[64px] justify-center !px-1', s.state === 'abandoned' ? 'bg-ink text-paper' : s.taskStatus === 'completed' ? 'bg-cobalt text-paper' : 'bg-lime')}>
              {s.state === 'abandoned' ? 'Wilted' : s.taskStatus === 'completed' ? 'Bloom' : s.taskStatus === 'carried' ? 'Carry' : 'Grown'}
            </span>
          </li>
        ))}
      </ul>
      {hasNextPage && (
        <Button variant="secondary" size="sm" className="mt-3" loading={isFetchingNextPage} onClick={() => fetchNextPage()}>
          Load more
        </Button>
      )}
    </div>
  );
}
