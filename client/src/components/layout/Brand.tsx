import type { ReactNode } from 'react';
import { useStreak } from '../../hooks/useForestData';
import Sprite from '../pixel/Sprite';
import { cx } from '../ui';
import { drawLogo } from '../../world/logo';
import { drawNavIcon } from '../../world/icons';

const LOGO = drawLogo();

/**
 * App mark: a stopwatch whose face holds a floating island and its tree, the
 * lime track around it the focus timer (see world/logo.ts). `size` is the
 * box it should fit; the art is drawn at the largest whole-number scale.
 */
export function BrandMark({ size = 32, className }: { size?: number; className?: string }) {
  return <Sprite buf={LOGO} scale={Math.max(1, Math.floor(size / LOGO.w))} className={className} />;
}

export function Wordmark({ size = 22, tagline }: { size?: number; tagline?: boolean }) {
  return (
    <span className="inline-flex flex-col leading-none whitespace-nowrap">
      <span className="font-dot" style={{ fontSize: size }}>
        Focus<span className="text-cobalt">Forest</span>
      </span>
      {tagline && <span className="mt-1 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-ink-muted">集中の森 · grow by focusing</span>}
    </span>
  );
}

/** Current streak. Cobalt and lit when alive, grey when cold. */
export function StreakChip({ className }: { className?: string }) {
  const { data } = useStreak();
  const n = data?.currentStreak ?? 0;
  return (
    <span className={cx('ff-key !cursor-default gap-1.5 !px-2.5', n ? 'ff-key-dark' : '', className)} title={n ? `${n}-day streak` : 'No streak yet — grow a tree today'}>
      <Sprite buf={drawNavIcon(n ? 'flame' : 'flame-cold')} scale={2} className="-my-1" />
      <span className={cx('ff-num text-[20px]', n ? 'text-lime' : 'text-ink-muted')}>{n}</span>
    </span>
  );
}

export function PageContainer({ children, className, narrow }: { children: ReactNode; className?: string; narrow?: boolean }) {
  return (
    <div className={cx('mx-auto w-full px-4 sm:px-6 pt-5 sm:pt-7 pb-28 md:pb-14', narrow ? 'max-w-[760px]' : 'max-w-[1120px]', className)}>
      {children}
    </div>
  );
}

/** Back-compat page header (poster style). */
export function PageHeader({ title, subtitle, right }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
      <div className="min-w-0">
        <h1 className="ff-title">{title}</h1>
        {subtitle && <p className="text-[16px] text-ink-muted mt-2">{subtitle}</p>}
      </div>
      {right && <div className="flex items-center gap-2 flex-wrap">{right}</div>}
    </div>
  );
}
