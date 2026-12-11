import type { ReactNode } from 'react';
import { useStreak } from '../../hooks/useForestData';
import PixelIcon from '../pixel/PixelIcon';
import { cx } from '../ui';

/** App mark: the pixel tree icon in a mint tile. */
export function BrandMark({ size = 32 }: { size?: number }) {
  const scale = Math.max(1, Math.floor((size - 8) / 12));
  return (
    <span
      className="inline-flex items-center justify-center rounded-px bg-mint text-night-900 border-2 border-night-900 shrink-0"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <PixelIcon name="tree" scale={scale} />
    </span>
  );
}

export function Wordmark({ size = 20 }: { size?: number }) {
  return (
    <span className="font-pixel font-semibold tracking-tight leading-none" style={{ fontSize: size }}>
      Focus<span className="text-mint">Forest</span>
    </span>
  );
}

/** Current streak with a flickering pixel flame. Grey when the streak is cold. */
export function StreakChip({ className }: { className?: string }) {
  const { data } = useStreak();
  const n = data?.currentStreak ?? 0;
  return (
    <span
      className={cx('inline-flex items-center gap-1.5 h-9 px-2.5 rounded-px border-2 border-night-600 bg-night-800', className)}
      title={n ? `${n}-day streak` : 'No streak yet — grow a tree today'}
    >
      <PixelIcon name="flame" scale={1} className={n ? 'text-ember ff-flame' : 'text-fog-dim'} />
      <span className={cx('ff-num text-[13px]', n ? 'text-fog' : 'text-fog-dim')}>{n}</span>
    </span>
  );
}

export function PageContainer({ children, className, narrow }: { children: ReactNode; className?: string; narrow?: boolean }) {
  return (
    <div className={cx('mx-auto w-full px-4 sm:px-6 pt-5 sm:pt-8 pb-28 md:pb-12', narrow ? 'max-w-[760px]' : 'max-w-[1120px]', className)}>
      {children}
    </div>
  );
}

/** Page title row: big pixel heading, optional subtitle and right-side controls. */
export function PageHeader({ title, subtitle, right }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
      <div className="min-w-0">
        <h1 className="ff-h1">{title}</h1>
        {subtitle && <p className="text-[14px] text-fog-muted mt-2">{subtitle}</p>}
      </div>
      {right && <div className="flex items-center gap-2 flex-wrap">{right}</div>}
    </div>
  );
}
