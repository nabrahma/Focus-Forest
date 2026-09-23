import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react';
import WeekForest from '../forest/WeekForest';
import { FallingLeaves } from '../forest/Ambient';
import { Landscape, TitleBar } from '../retro';
import { useIsMobile } from '../../hooks/useIsMobile';
import { Avatar, Chip } from '../ui';
import { addDays, GLOW_NAMES, isoWeekId, longDate, rangeLabel, stageName, weekDates } from '../../lib/forest';
import { emptyDay, weekComplete, type CalDay } from './model';

interface Props {
  monday: string | null;
  days: Map<string, CalDay>;
  today: string;
  mode: 'solo' | 'group';
  title?: string;
  onClose: () => void;
  onNavigate: (monday: string) => void;
}

/**
 * The full-screen weekly forest (PRD 3.7 — "the most emotional screen in the
 * app"): a floating island of the week's seven plots, drifting clouds, falling
 * leaves and wind moving through the trees.
 */
export default function WeekOverlay({ monday, days, today, mode, title, onClose, onNavigate }: Props) {
  const [selected, setSelected] = useState<CalDay | null>(null);
  const narrow = useIsMobile(700);

  useEffect(() => {
    setSelected(null);
  }, [monday]);

  useEffect(() => {
    if (!monday) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onNavigate(addDays(monday, -7));
      if (e.key === 'ArrowRight' && addDays(monday, 7) <= today) onNavigate(addDays(monday, 7));
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [monday, onClose, onNavigate, today]);

  const dates = monday ? weekDates(monday) : [];
  const week = dates.map(d => days.get(d) ?? emptyDay(d));
  const complete = weekComplete(week);
  const grown = week.filter(d => d.totalSessions > 0 || (d.members?.length ?? 0) > 0).length;
  const fullTrees = mode === 'group'
    ? week.reduce((n, d) => n + (d.members ?? []).filter(m => m.stage >= 4).length, 0)
    : week.filter(d => d.stage >= 4).length;
  const sessions = week.reduce((n, d) => n + d.totalSessions, 0);
  const canNext = monday ? addDays(monday, 7) <= today : false;

  return createPortal(
    <AnimatePresence>
      {monday && (
        <motion.div
          className="fixed inset-0 z-[90] bg-sky overflow-hidden flex flex-col"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          role="dialog"
          aria-modal="true"
          aria-label={`Forest for ${rangeLabel(dates[0], dates[6])}`}
        >
          <Landscape className="absolute inset-0" accentTree />
          <FallingLeaves count={10} />

          {/* Header */}
          <div className="relative z-10 flex items-start justify-between gap-3 px-3 sm:px-6 pt-3 sm:pt-5">
            <motion.div initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="ff-window max-w-[560px] w-full sm:w-auto">
              <TitleBar title={`Week ${isoWeekId(monday).split('W')[1]}`} />
              <div className="px-4 py-3">
                <div className="ff-label">{title ?? 'Your forest'}</div>
                <h2 className="ff-display font-bold text-[22px] sm:text-[26px] leading-tight">{rangeLabel(dates[0], dates[6])}</h2>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {complete ? (
                    <Chip tone="green">
                      <Check size={12} strokeWidth={3} /> Forest complete
                    </Chip>
                  ) : (
                    <Chip tone="neutral">{grown} of 7 days grown</Chip>
                  )}
                  <Chip tone="mint">{fullTrees} full tree{fullTrees === 1 ? '' : 's'}</Chip>
                  <Chip tone="neutral">{sessions} sessions</Chip>
                </div>
              </div>
            </motion.div>
            <button onClick={onClose} className="ff-btn ff-btn-secondary ff-btn-sm !w-10 !px-0 !h-10 shrink-0" aria-label="Close forest view">
              <X size={20} />
            </button>
          </div>

          {/* Scene */}
          <div className="relative z-10 flex-1 min-h-0 flex items-end justify-center px-2 sm:px-16 pb-2">
            <button
              onClick={() => onNavigate(addDays(monday, -7))}
              className="absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 z-10 ff-btn ff-btn-secondary ff-btn-sm !w-11 !h-11 !px-0"
              aria-label="Previous week"
            >
              <ChevronLeft size={22} />
            </button>
            <AnimatePresence mode="wait">
              <motion.div
                key={monday}
                initial={{ opacity: 0, y: 30, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -20, scale: 0.98 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-[1200px] h-full max-h-[70vh]"
              >
                <WeekForest days={week} today={today} mode={mode} layout={narrow ? 'grid' : 'row'} selectedDate={selected?.date} onSelect={d => setSelected(d.date > today ? null : d)} />
              </motion.div>
            </AnimatePresence>
            <button
              onClick={() => canNext && onNavigate(addDays(monday, 7))}
              disabled={!canNext}
              className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 z-10 ff-btn ff-btn-secondary ff-btn-sm !w-11 !h-11 !px-0"
              aria-label="Next week"
            >
              <ChevronRight size={22} />
            </button>
          </div>

          {/* Selected day */}
          <div className="relative z-10 px-3 sm:px-8 pb-4 sm:pb-6 flex justify-center min-h-[92px]">
            <AnimatePresence mode="wait">
              {selected ? (
                <motion.div
                  key={selected.date}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="ff-card px-4 py-3 w-full max-w-[560px]"
                >
                  <div className="ff-label">{longDate(selected.date)}</div>
                  {mode === 'group' ? (
                    (selected.members?.length ?? 0) === 0 ? (
                      <p className="ff-display font-bold text-[15px] mt-1">Nobody studied — a bare day for the group.</p>
                    ) : (
                      <div className="flex flex-wrap gap-3 mt-2">
                        {selected.members!.map(m => (
                          <span key={m.userId} className="inline-flex items-center gap-2 text-[12px] font-semibold">
                            <Avatar name={m.name} size={26} ring={m.isMe} /> {m.isMe ? 'You' : m.name.split(' ')[0]} · {stageName(m.stage)}
                          </span>
                        ))}
                      </div>
                    )
                  ) : selected.isBare ? (
                    <p className="ff-display font-bold text-[15px] mt-1">Bare soil. No sessions this day.</p>
                  ) : selected.totalSessions === 0 ? (
                    <p className="ff-display font-bold text-[15px] mt-1">{selected.date === today ? 'Today’s seed is planted — go grow it.' : 'Nothing planted.'}</p>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span className="ff-display font-bold text-[17px] mr-1">{stageName(selected.stage)}</span>
                      <Chip tone="neutral">{selected.totalSessions} session{selected.totalSessions > 1 ? 's' : ''}</Chip>
                      {selected.glowLevel > 0 && (
                        <Chip tone="gold">
                          <Sparkles size={12} /> {GLOW_NAMES[selected.glowLevel]}
                        </Chip>
                      )}
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="self-center ff-chip bg-cream shadow-neo-sm">
                  Tap a day to see its tree
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
