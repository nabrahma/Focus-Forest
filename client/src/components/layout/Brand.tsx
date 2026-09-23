import { Link } from 'react-router-dom';
import { Flame } from 'lucide-react';
import type { ReactNode } from 'react';
import { useStreak } from '../../hooks/useForestData';
import { cx } from '../ui';

/** The brand mark: a teal app tile with a little riso tree. */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#A8D5D3" stroke="#1E1E1C" strokeWidth="2.5" />
      <path d="M14.6 25.5 L15 17.5 L17 17.5 L17.4 25.5 Z" fill="#8A5A3B" stroke="#1E1E1C" strokeWidth="1.6" strokeLinejoin="round" />
      <path
        d="M9.5 17.5 C6.5 17.5 6.3 13.2 9.2 12.6 C8.6 9.6 12 7.4 14.3 9 C15.4 6.2 19.6 6.4 20.2 9.4 C23.2 8.9 25 12.2 23.2 14.2 C25 16.4 23.2 18.6 20.8 17.7 C19.5 19.5 16.4 19.4 15.6 17.9 C13.8 19.3 10.8 19 9.5 17.5 Z"
        fill="#79A957"
        stroke="#1E1E1C"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M12 12.4 C12.6 10.9 14.4 10.4 15.6 11.2" stroke="#C6DE8E" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ size = 18 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <BrandMark size={size * 1.6} />
      <span className="ff-display font-bold tracking-[-0.02em]" style={{ fontSize: size }}>
        FocusForest
      </span>
    </span>
  );
}

/** Streak counter — PRD 3.10 says the streak is displayed prominently. */
export function StreakChip({ className }: { className?: string }) {
  const { data } = useStreak();
  const n = data?.currentStreak ?? 0;
  return (
    <Link
      to="/stats"
      className={cx('inline-flex items-center gap-1 h-8 px-2 rounded-md border-2 border-transparent hover:border-ink hover:bg-mustard-soft transition-colors', className)}
      title={`${n}-day streak`}
      aria-label={`${n}-day streak`}
    >
      <Flame size={17} strokeWidth={2.4} className={n > 0 ? 'ff-flame text-ink' : 'text-ink/35'} fill={n > 0 ? '#EE7B4E' : 'none'} />
      <span className="ff-display font-bold text-[14px] tabular-nums">{n}</span>
    </Link>
  );
}

/**
 * Page body inside the desktop. `fit` pages fill exactly one screen on large
 * displays (their windows scroll inside); on phones everything stacks and the
 * page scrolls normally.
 */
export function PageContainer({ children, fit, className }: { children: ReactNode; fit?: boolean; className?: string }) {
  return (
    <div className={cx('mx-auto w-full max-w-[1360px] px-3 sm:px-5 lg:px-6 pt-3 sm:pt-4 pb-6 lg:pb-5', fit && 'lg:h-full lg:min-h-[620px]', className)}>
      {children}
    </div>
  );
}
