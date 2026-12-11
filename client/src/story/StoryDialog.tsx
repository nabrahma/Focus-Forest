import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { cx } from '../components/ui';
import MioPortrait from './MioPortrait';
import { type Line, SPEAKER_NAMES } from './story';
import { sfxBlip } from '../lib/sfx';

/**
 * Visual-novel dialogue: Mio's portrait, a name plate, text that types itself
 * out. Click, Space or Enter finishes the line, then advances. Esc skips.
 */
export default function StoryDialog({ open, title, kanji, lines, onClose }: { open: boolean; title?: string; kanji?: string; lines: Line[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(0);
  const line = lines[i];
  const full = line ? line.text.length : 0;
  const typing = shown < full;
  const timer = useRef<number>();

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

  const advance = useCallback(() => {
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
        advance();
      } else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, advance, onClose]);

  const who = line?.who ?? 'narrator';
  const name = SPEAKER_NAMES[who];
  const mio = who === 'mio';

  return createPortal(
    <AnimatePresence>
      {open && line && (
        <motion.div className="fixed inset-0 z-[120] flex items-end justify-center p-3 sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <div className="absolute inset-0 bg-cobalt-night/55" onClick={advance} aria-hidden />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title ?? 'Mio'}
            className="relative w-full max-w-[820px] flex items-end gap-0 sm:gap-4"
            initial={{ y: 30 }}
            animate={{ y: 0 }}
            exit={{ y: 20 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          >
            {/* portrait stands on the box, like a VN sprite */}
            <div className={cx('hidden sm:block shrink-0 transition-opacity', mio ? 'opacity-100' : 'opacity-40')}>
              <MioPortrait face={line.face ?? 'calm'} scale={3} talking={mio && typing} className="drop-shadow-[4px_4px_0_#0D0D14]" />
            </div>
            <div className="flex-1 min-w-0 ff-panel !shadow-hard-lg cursor-pointer select-none" onClick={advance}>
              <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-2 border-b-[3px] border-ink">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="sm:hidden">
                    <MioPortrait face={line.face ?? 'calm'} scale={1} talking={mio && typing} />
                  </span>
                  {name.name ? (
                    <span className={cx('ff-chip !h-8 !text-[13px]', who === 'mio' ? 'bg-lime' : who === 'sora' ? 'bg-cobalt text-paper' : 'bg-paper-2')}>
                      {name.name} <span className="font-dot normal-case tracking-normal">{name.jp}</span>
                    </span>
                  ) : (
                    <span className="ff-label text-ink-muted">Narration</span>
                  )}
                </div>
                {title && (
                  <span className="font-mono text-[11px] text-ink-muted truncate">
                    {title} {kanji && <span className="font-dot text-[15px] text-ink">{kanji}</span>}
                  </span>
                )}
              </div>
              <p
                className={cx('px-4 sm:px-5 pt-4 pb-3 min-h-[112px] text-[18px] sm:text-[20px] leading-relaxed', who === 'narrator' && 'italic text-ink-soft', who === 'journal' && 'text-cobalt')}
                aria-live="polite"
              >
                {line.text.slice(0, shown)}
                {typing && <span className="ff-blink">▌</span>}
              </p>
              <div className="flex items-center justify-between px-4 pb-3">
                <div className="flex gap-1.5" aria-hidden>
                  {lines.map((_, k) => (
                    <span key={k} className={cx('w-2 h-2 border-2 border-ink', k <= i ? 'bg-ink' : '')} />
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      onClose();
                    }}
                    className="ff-link !text-ink-muted"
                  >
                    Skip
                  </button>
                  <span className={cx('text-[18px] text-cobalt', !typing && 'ff-blink')}>{i + 1 < lines.length ? '▼' : '■'}</span>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
