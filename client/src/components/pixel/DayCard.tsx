import { useEffect, useRef, useState } from 'react';
import { CARD_H, CARD_W, cardTitleForDay, rarityOf, renderCard, type CardDay } from '../../world/cards';
import { useAuthStore } from '../../stores/authStore';
import { longDate } from '../../lib/forest';
import { cx } from '../ui';

export type { CardDay } from '../../world/cards';
export { RARITIES, rarityOf, cardNumber, shareCard } from '../../world/cards';

interface Props {
  day: CardDay;
  /** Day index since the user started (card number). */
  number: number;
  minutes?: number;
  /** Scale of the 192×266 card; snapped so each art pixel is whole device pixels. */
  scale?: number;
  today?: boolean;
  className?: string;
  tilt?: boolean;
}

/** Collectible day card — a pixel poster, rendered on canvas (see world/cards.ts). */
export default function DayCard({ day, number, minutes, scale = 2, today, className, tilt }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const seed = useAuthStore(s => s.user?.id ?? 'guest');
  const [ready, setReady] = useState(false);
  const t = cardTitleForDay(day, today);
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const s = Math.max(1, Math.floor(scale * dpr)) / dpr;

  useEffect(() => {
    let alive = true;
    renderCard({ day, n: number, minutes, seed, today }).then(cv => {
      if (!alive || !ref.current) return;
      const ctx = ref.current.getContext('2d')!;
      ctx.clearRect(0, 0, CARD_W, CARD_H);
      ctx.drawImage(cv, 0, 0);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [day, number, minutes, seed, today]);

  return (
    <canvas
      ref={ref}
      width={CARD_W}
      height={CARD_H}
      role="img"
      aria-label={`${t.full}, ${longDate(day.date)} — ${rarityOf(day).name}. ${day.totalSessions} sessions.`}
      className={cx('pixel block shadow-hard-lg bg-paper-3 transition-[transform,opacity] duration-200', ready ? 'opacity-100' : 'opacity-0', tilt && 'hover:-translate-y-1 hover:-rotate-1', className)}
      style={{ width: CARD_W * s, height: CARD_H * s }}
    />
  );
}
