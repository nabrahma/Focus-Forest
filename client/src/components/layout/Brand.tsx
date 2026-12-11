import type { ReactNode } from 'react';
import { useStreak } from '../../hooks/useForestData';
import PixelIcon from '../pixel/PixelIcon';
import { cx } from '../ui';

/** App mark: a pixel tree on a lime tile. */
export function BrandMark({ size = 32 }: { size?: number }) {
  const scale = Math.max(1, Math.floor((size - 8) / 12));
  return (
    <span className="inline-flex items-center justify-center bg-lime text-ink border-[3px] border-ink shrink-0" style={{ width: size, height: size }} aria-hidden>
      <PixelIcon name="tree" scale={scale} />
    </span>
  );
}

export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <span className="font-dot leading-none whitespace-nowrap" style={{ fontSize: size }}>
      Focus<span className="text-cobalt">Forest</span>
    </span>
  );
}

/** Current streak. Cobalt and lit when alive, grey when cold. */
export function StreakChip({ className }: { className?: string }) {
  const { data } = useStreak();
  const n = data?.currentStreak ?? 0;
  return (
    <span
      className={cx('inline-flex items-center gap-1.5 h-10 px-2.5 border-[3px] border-ink', n ? 'bg-cobalt text-paper' : 'bg-paper text-ink-muted', className)}
      title={n ? `${n}-day streak` : 'No streak yet — grow a tree today'}
    >
      <PixelIcon name="flame" scale={1} className={n ? 'text-lime' : ''} />
      <span className="ff-num text-[17px]">{n}</span>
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
