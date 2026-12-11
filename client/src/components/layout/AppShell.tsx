import { Suspense, useEffect, useState, type CSSProperties } from 'react';
import { motion } from 'framer-motion';
import { Link, NavLink, useLocation, useOutlet } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useSessionStore } from '../../stores/sessionStore';
import { useCountdown } from '../../hooks/useCountdown';
import { useStreak, useTreeCalendar, useTreeToday } from '../../hooks/useForestData';
import { POINTS_PER_TREE, formatClock } from '../../lib/forest';
import { nextLandmark } from '../../world/world';
import { Avatar, Meter, cx } from '../ui';
import PixelIcon, { type PixelIconName } from '../pixel/PixelIcon';
import SessionEngine from '../session/SessionEngine';
import { BrandMark, StreakChip, Wordmark } from './Brand';
import DevPanel from './DevPanel';
import PageSkeleton from './PageSkeleton';
import { preloadAllPages, preloadRoute } from '../../routes';
import { isDevMode } from '../../dev/devMode';

/** The whole app: four places, nothing else. */
export const NAV: { to: string; label: string; kanji: string; icon: PixelIconName; end?: boolean }[] = [
  { to: '/', label: 'Focus', kanji: '集中', icon: 'timer', end: true },
  { to: '/forest', label: 'Forest', kanji: '森', icon: 'tree' },
  { to: '/ranks', label: 'Ranks', kanji: '順位', icon: 'trophy' },
  { to: '/me', label: 'Me', kanji: '私', icon: 'user' },
];

/** Warm a page's code and data as soon as the pointer or focus heads its way. */
export function prefetch(to: string) {
  const go = () => preloadRoute(to);
  return { onMouseEnter: go, onFocus: go, onTouchStart: go };
}

/** While focusing, the app is the timer: no navigation, no distractions. */
const IMMERSIVE = new Set(['starting', 'focus']);

export default function AppShell() {
  const location = useLocation();
  const outlet = useOutlet();
  const phase = useSessionStore(s => s.phase);
  const onFocusPage = location.pathname === '/';
  const immersive = onFocusPage && IMMERSIVE.has(phase);
  const [dev] = useState(isDevMode);

  useEffect(() => preloadAllPages(), []);

  // Full-bleed pages size themselves from these.
  const chrome = {
    '--ff-top': immersive ? '0px' : '67px',
    '--ff-bottom': immersive ? '0px' : 'var(--ff-bottom-nav)',
  } as CSSProperties;

  return (
    <div className="min-h-[100dvh] flex flex-col [--ff-bottom-nav:calc(68px+env(safe-area-inset-bottom))] md:[--ff-bottom-nav:39px]" style={chrome}>
      <SessionEngine />
      {!immersive && <TopBar dev={dev} />}
      {!immersive && !onFocusPage && <RunningBanner />}

      <main className="flex-1 min-w-0" id="ff-main">
        <Suspense fallback={<PageSkeleton />}>
          <motion.div key={location.pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.16 }}>
            {outlet}
          </motion.div>
        </Suspense>
      </main>

      {!immersive && <StatusBar />}
      {!immersive && <BottomNav />}
    </div>
  );
}

function TopBar({ dev }: { dev: boolean }) {
  const user = useAuthStore(s => s.user);
  return (
    <header className="sticky top-0 z-40 bg-paper border-b-[3px] border-ink">
      <div className="mx-auto max-w-[1400px] h-16 px-3 sm:px-5 flex items-center gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0" aria-label="FocusForest home">
          <BrandMark size={36} />
          <span className="hidden sm:inline">
            <Wordmark size={22} />
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-1.5 mx-auto" aria-label="Main">
          {NAV.map(item => (
            <NavLink key={item.to} to={item.to} end={item.end} {...prefetch(item.to)} className="ff-tab">
              <PixelIcon name={item.icon} scale={1} />
              <span>{item.label}</span>
              <span className="text-[13px] opacity-60" aria-hidden>
                {item.kanji}
              </span>
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto md:ml-0 flex items-center gap-2">
          {dev && <DevPanel />}
          <StreakChip />
          <Link to="/me" {...prefetch('/me')} className="hidden md:inline-flex" aria-label="Your profile">
            <Avatar name={user?.name} url={user?.avatarUrl} size={40} />
          </Link>
        </div>
      </div>
    </header>
  );
}

/**
 * The poster's bottom strip: today's tree "loading", and the next landmark
 * the island will unlock. Desktop only — phones get the tab bar instead.
 */
function StatusBar() {
  const { data: today } = useTreeToday();
  const { data: trees } = useTreeCalendar();
  const { data: streak } = useStreak();
  const progress = Math.min(1, (today?.stageProgress ?? today?.stage ?? 0) / POINTS_PER_TREE);
  const next = trees ? nextLandmark({ grownDays: trees.filter(t => t.totalSessions > 0).length, bestStreak: streak?.longestStreak ?? 0 }) : null;
  return (
    <footer className="hidden md:block fixed bottom-0 inset-x-0 z-30 bg-lime border-t-[3px] border-ink">
      <div className="mx-auto max-w-[1400px] h-9 px-5 flex items-center gap-4 text-[15px]">
        <span className="whitespace-nowrap">Today’s tree loading…</span>
        <Meter value={progress} segments={10} className="!p-[2px] !border-2 [&>span]:!h-2.5 [&>span]:!w-3" label="Today's growth" />
        <span className="ff-num text-cobalt">{Math.round(progress * 100)}%</span>
        <span className="ml-auto text-ink-soft truncate">
          {next ? (
            <>
              Next on your island: <b className="font-normal text-cobalt">{next.landmark.name}</b> —{' '}
              {next.daysLeft ? `${next.daysLeft} more day${next.daysLeft === 1 ? '' : 's'} of focus` : `a ${next.landmark.need.bestStreak}-day streak`}
            </>
          ) : (
            'Every landmark unlocked. Keep the forest growing.'
          )}
        </span>
      </div>
    </footer>
  );
}

/** Phones: a thumb-reach tab bar. */
function BottomNav() {
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-paper border-t-[3px] border-ink pb-[env(safe-area-inset-bottom)]" aria-label="Main">
      <div className="grid grid-cols-4 h-[65px]">
        {NAV.map(item => (
          <NavLink key={item.to} to={item.to} end={item.end} {...prefetch(item.to)} className="relative flex flex-col items-center justify-center gap-1">
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="nav-on" className="absolute inset-1 bg-ink" transition={{ type: 'spring', stiffness: 600, damping: 42 }} />}
                <PixelIcon name={item.icon} scale={2} className={cx('relative', isActive ? 'text-lime' : 'text-ink')} />
                <span className={cx('relative font-dot text-[13px] leading-none', isActive ? 'text-lime' : 'text-ink')}>{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

/** A timer keeps running while you look at other tabs — keep it one tap away. */
function RunningBanner() {
  const phase = useSessionStore(s => s.phase);
  const deadline = useSessionStore(s => s.deadline);
  const left = useCountdown(deadline);
  const running = phase === 'focus' || phase === 'break' || phase === 'longBreak';
  if (!running) return null;
  const focusing = phase === 'focus';
  return (
    <Link to="/" className={cx('block border-b-[3px] border-ink text-center py-2 text-[16px]', focusing ? 'bg-cobalt text-paper' : 'bg-lime text-ink')}>
      {focusing ? 'Focusing' : 'On a break'} · <span className="ff-num">{formatClock(left ?? 0)}</span> — back to the timer
    </Link>
  );
}
