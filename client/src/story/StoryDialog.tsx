import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { cx } from '../components/ui';
import MioPortrait from './MioPortrait';
import { type Line, SPEAKER_NAMES } from './story';
import { sfxBlip } from '../lib/sfx';

/** How long a line must be on screen, and then fully shown, before a press counts. */
const BEAT = 350;

/** A 1-art-pixel paper outline around the portrait, then a hard ink shadow. */
const outline = (s: number) =>
  [`0 ${-s}px 0 #EEEDE3`, `0 ${s}px 0 #EEEDE3`, `${-s}px 0 0 #EEEDE3`, `${s}px 0 0 #EEEDE3`, `${s * 2}px ${s * 2}px 0 #0D0D14`]
    .map(d => `drop-shadow(${d})`)
    .join(' ');

/**
 * Visual-novel dialogue, in the style of a handheld RPG text box: a dark framed
 * box with the speaker's name on a tab, text that types itself out, and Mio's
 * portrait standing on the box (fully opaque) whenever she is the one talking.
 * Click, Space or Enter finishes the line, then advances. Esc skips. Each step
 * needs its own press: a held key never runs through the lines, and a line
 * stays a beat after it appears so a quick double press can't swallow it.
 */
export default function StoryDialog({ open, title, lines, onClose }: { open: boolean; title?: string; lines: Line[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(0);
  const [small, setSmall] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);
  const line = lines[i];
  const full = line ? line.text.length : 0;
  const typing = shown < full;
  const timer = useRef<number | undefined>(undefined);
  const since = useRef(0);

  useEffect(() => {
    const on = () => setSmall(window.innerWidth < 640);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  useEffect(() => {
    if (open) {
      setI(0);
      setShown(0);
    }
  }, [open, lines]);

  useEffect(() => {
    if (!open || !line) return;
    setShown(0);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setShown(line.text.length);
      return;
    }
    let n = 0;
    timer.current = window.setInterval(() => {
      n += 1;
      setShown(n);
      if (line.who === 'mio' && n % 3 === 0) sfxBlip();
      if (n >= line.text.length) window.clearInterval(timer.current);
    }, 26);
    return () => window.clearInterval(timer.current);
  }, [open, line]);

  // a new line, or the end of its typing, starts a fresh beat
  useEffect(() => {
    since.current = performance.now();
  }, [open, line, typing]);

  const advance = useCallback(() => {
    if (performance.now() - since.current < BEAT) return;
    if (typing) {
      window.clearInterval(timer.current);
      setShown(full);
      return;
    }
    if (i + 1 < lines.length) setI(i + 1);
    else onClose();
  }, [typing, full, i, lines.length, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) advance(); // held down: wait for a new press
      } else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, advance, onClose]);

  const who = line?.who ?? 'narrator';
  const name = SPEAKER_NAMES[who];
  const mio = who === 'mio';
  const scale = small ? 3 : 5;
  const tuck = 3 * scale; // just the bust's cut-off edge hides behind the box

  return createPortal(
    <AnimatePresence>
      {open && line && (
        <motion.div className="fixed inset-0 z-[120] flex items-end justify-center p-3 sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <div className="absolute inset-0 bg-cobalt-night/70" onClick={advance} aria-hidden />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title ?? 'Mio'}
            className="relative w-full max-w-[860px] cursor-pointer select-none"
            style={{ marginTop: 56 * scale }}
            onClick={advance}
            initial={{ y: 30 }}
            animate={{ y: 0 }}
            exit={{ y: 20 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          >
            {/* chapter title, above the box on the left */}
            {title && (
              <div className="absolute left-0 font-dot text-[13px] sm:text-[15px] text-paper" style={{ bottom: 'calc(100% + 34px)' }}>
                {title}
              </div>
            )}

            {/* Mio stands on the box while she speaks; gone (not faded) otherwise */}
            <AnimatePresence>
              {mio && (
                <motion.div
                  key="mio"
                  className="absolute right-4 sm:right-10 pointer-events-none"
                  style={{ bottom: `calc(100% - ${tuck}px)`, filter: outline(scale) }}
                  initial={{ y: 24, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 24, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 30 }}
                >
                  <MioPortrait face={line.face ?? 'calm'} scale={scale} talking={typing} />
                </motion.div>
              )}
            </AnimatePresence>

            {/* the box: ink, with a paper rule inside the frame */}
            <div className="relative bg-ink border-[3px] border-ink shadow-[6px_6px_0_0_#0B1666]">
              <div className="border-2 border-paper-4 m-[3px] px-4 sm:px-6 pt-6 pb-3">
                <p
                  className={cx(
                    'min-h-[96px] sm:min-h-[104px] text-[18px] sm:text-[21px] leading-[1.6] text-paper',
                    who === 'narrator' && 'italic text-paper-3',
                    who === 'journal' && 'text-cobalt-light',
                    who === 'murmur' && 'italic tracking-wide text-paper-4',
                    who === 'wren' && 'text-lime-light'
                  )}
                  aria-live="polite"
                >
                  {line.text.slice(0, shown)}
                  {typing && <span className="ff-blink text-lime">▌</span>}
                </p>
                <div className="relative flex items-center justify-between h-7">
                  <div className="flex gap-1.5" aria-hidden>
                    {lines.map((_, k) => (
                      <span key={k} className={cx('w-2 h-2 border-2', k <= i ? 'bg-lime border-lime' : 'border-paper-4')} />
                    ))}
                  </div>
                  <span className={cx('absolute left-1/2 -translate-x-1/2 text-[16px] text-lime', !typing && 'ff-blink')} aria-hidden>
                    {typing ? '' : i + 1 < lines.length ? '▼' : '■'}
                  </span>
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      onClose();
                    }}
                    className="font-mono text-[12px] uppercase tracking-wider text-paper-4 hover:text-paper underline underline-offset-4"
                  >
                    Skip
                  </button>
                </div>
              </div>

              {/* speaker tab, notched on the right like a cartridge label */}
              <div className="absolute -top-[22px] left-3 sm:left-5 flex items-center h-[38px] pl-3 pr-7 bg-ink" style={{ clipPath: 'polygon(0 0, calc(100% - 18px) 0, 100% 100%, 0 100%)' }}>
                <span className={cx('font-dot text-[17px] sm:text-[19px] tracking-[0.12em] uppercase', mio ? 'text-lime' : who === 'sora' ? 'text-cobalt-light' : who === 'wren' ? 'text-lime-light' : who === 'murmur' ? 'text-paper-4 italic' : 'text-paper-3')}>
                  {name.name || 'Narration'}
                </span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
