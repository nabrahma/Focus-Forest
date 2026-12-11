import { Suspense, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Link, NavLink, useLocation, useOutlet } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useSessionStore } from '../../stores/sessionStore';
import { useCountdown } from '../../hooks/useCountdown';
import { formatClock } from '../../lib/forest';
import { Avatar, cx } from '../ui';
import PixelIcon, { type PixelIconName } from '../pixel/PixelIcon';
import SessionEngine from '../session/SessionEngine';
import { BrandMark, StreakChip, Wordmark } from './Brand';
import DevPanel from './DevPanel';
import PageSkeleton from './PageSkeleton';
import { preloadAllPages, preloadRoute } from '../../routes';
import { isDevMode } from '../../dev/devMode';

/** The whole app: four places, nothing else. */
export const NAV: { to: string; label: string; icon: PixelIconName; end?: boolean }[] = [
  { to: '/', label: 'Focus', icon: 'timer', end: true },
  { to: '/forest', label: 'Forest', icon: 'tree' },
  { to: '/ranks', label: 'Ranks', icon: 'trophy' },
  { to: '/me', label: 'Me', icon: 'user' },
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

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <SessionEngine />
      {!immersive && <TopBar dev={dev} />}
      {!immersive && !onFocusPage && <RunningBanner />}

      <main className="flex-1 min-w-0" id="ff-main">
        <Suspense fallback={<PageSkeleton />}>
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {outlet}
          </motion.div>
        </Suspense>
      </main>

      {!immersive && <BottomNav />}
    </div>
  );
}

function TopBar({ dev }: { dev: boolean }) {
  const user = useAuthStore(s => s.user);
  return (
    <header className="sticky top-0 z-40 bg-night/85 backdrop-blur-md border-b-2 border-night-700">
      <div className="mx-auto max-w-[1120px] h-16 px-4 sm:px-6 flex items-center gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0" aria-label="FocusForest home">
          <BrandMark size={34} />
          <span className="hidden sm:inline">
            <Wordmark size={21} />
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-1 mx-auto bg-night-900 border-2 border-night-700 rounded-px p-1" aria-label="Main">
          {NAV.map(item => (
            <NavLink key={item.to} to={item.to} end={item.end} {...prefetch(item.to)} className="ff-tab">
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="nav-pill" className="absolute inset-0 bg-mint rounded-[4px]" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
                  <PixelIcon name={item.icon} scale={1} className="relative" />
                  <span className="relative">{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto md:ml-0 flex items-center gap-2">
          {dev && <DevPanel />}
          <StreakChip />
          <Link to="/me" {...prefetch('/me')} className="hidden md:inline-flex rounded-px" aria-label="Your profile">
            <Avatar name={user?.name} url={user?.avatarUrl} size={36} />
          </Link>
        </div>
      </div>
    </header>
  );
}

/** Phones: a thumb-reach tab bar. */
function BottomNav() {
  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-night-900/95 backdrop-blur-md border-t-2 border-night-700 pb-[env(safe-area-inset-bottom)]"
      aria-label="Main"
    >
      <div className="grid grid-cols-4 h-[66px]">
        {NAV.map(item => (
          <NavLink key={item.to} to={item.to} end={item.end} {...prefetch(item.to)} className="relative flex flex-col items-center justify-center gap-1">
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="nav-dot" className="absolute top-0 h-[3px] w-10 bg-mint" />}
                <PixelIcon name={item.icon} scale={2} className={isActive ? 'text-mint' : 'text-fog-dim'} />
                <span className={cx('font-pixel text-[13px] leading-none', isActive ? 'text-fog' : 'text-fog-dim')}>{item.label}</span>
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
    <Link
      to="/"
      className={cx(
        'block border-b-2 text-center py-2 font-mono text-[12px] font-bold tracking-[0.08em] uppercase',
        focusing ? 'bg-mint text-night-900 border-night-900' : 'bg-gold text-night-900 border-night-900'
      )}
    >
      {focusing ? 'Focusing' : 'On a break'} · {formatClock(left ?? 0)} — back to timer
    </Link>
  );
}
