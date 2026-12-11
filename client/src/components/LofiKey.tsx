import { useEffect, useRef, useState } from 'react';
import Sprite from './pixel/Sprite';
import { drawNavIcon } from '../world/icons';
import { lofi, useLofi } from '../lib/lofi';
import { cx } from './ui';

const RADIO = drawNavIcon('radio');

/** Four pixel bars that dance to the radio. */
function Eq({ on }: { on: boolean }) {
  const [lv, setLv] = useState([0, 0, 0, 0]);
  const raf = useRef(0);
  useEffect(() => {
    if (!on) return setLv([0, 0, 0, 0]);
    let last = 0;
    const tick = (t: number) => {
      if (t - last > 90) {
        // stepped, not smooth: it's a pixel meter
        setLv(lofi.levels(4).map(v => Math.round(v * 4) / 4));
        last = t;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [on]);
  return (
    <span className="flex items-end gap-[2px] h-4" aria-hidden>
      {lv.map((v, k) => (
        <span key={k} className={cx('w-[3px]', on ? 'bg-lime' : 'bg-paper-4')} style={{ height: `${Math.max(2, Math.round(v * 16))}px` }} />
      ))}
    </span>
  );
}

/**
 * Amagi FM: play or stop the lofi radio. Like a live stream, there's no skip
 * and no choosing; the station plays what it plays. Hover shows the track.
 */
export default function LofiKey({ compact, className }: { compact?: boolean; className?: string }) {
  const { on, track } = useLofi();
  const label = on ? `Amagi FM · “${track.title}” · ${track.key}` : 'Amagi FM · lofi beats to focus to';
  return (
    <button
      type="button"
      onClick={() => void lofi.toggle()}
      aria-pressed={on}
      aria-label={on ? 'Stop the lofi radio' : 'Play the lofi radio'}
      title={label}
      className={cx('ff-key border-[3px] border-ink !gap-2 shadow-hard-sm', compact ? '!h-10 !px-2' : '!px-2.5', on && 'ff-key-dark', className)}
    >
      <Sprite buf={RADIO} scale={compact ? 1 : 2} className={compact ? '' : '-my-1'} />
      <Eq on={on} />
      {!compact && <span className={cx('font-mono text-[11px] font-bold uppercase tracking-wider', on ? 'text-lime' : 'text-ink-muted')}>{on ? 'On air' : 'Lofi'}</span>}
    </button>
  );
}

/** A one-line "now playing" for places with room for it. */
export function NowPlaying({ className }: { className?: string }) {
  const { on, track } = useLofi();
  if (!on) return null;
  return (
    <span className={cx('font-mono text-[11px] truncate', className)}>
      ♪ Amagi FM · “{track.title}” · {track.key}
    </span>
  );
}
