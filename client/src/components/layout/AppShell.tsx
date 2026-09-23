import { Suspense, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, NavLink, useLocation, useOutlet } from 'react-router-dom';
import { CalendarDays, Coffee, Home, LayoutGrid, ShieldCheck, Timer, Trophy, Users } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useSessionStore } from '../../stores/sessionStore';
import { useCountdown } from '../../hooks/useCountdown';
import { formatClock, greeting } from '../../lib/forest';
import { Avatar, cx } from '../ui';
import SessionEngine from '../session/SessionEngine';
import { BrandMark, StreakChip } from './Brand';
import DevPanel from './DevPanel';
import PageSkeleton from './PageSkeleton';
import { preloadAllPages, preloadRoute } from '../../routes';
import { isDevMode } from '../../dev/devMode';
import {
  DesktopIcon, IconBag, IconComputer, IconFolder, IconGlobe, Wallpaper, clockText, dateText, useNow,
} from '../retro';

export const NAV = [
  { to: '/dashboard', label: 'Grow', slug: 'grow', icon: Home },
  { to: '/stats', label: 'Overview', slug: 'overview', icon: LayoutGrid },
  { to: '/calendar', label: 'Calendar', slug: 'calendar', icon: CalendarDays },
  { to: '/groups', label: 'Groups', slug: 'groups', icon: Users },
  { to: '/leaderboard', label: 'Ranks', slug: 'ranks', icon: Trophy },
] as const;

/** Warm a page's code and data as soon as the pointer or focus heads its way. */
export function prefetch(to: string) {
  const go = () => preloadRoute(to);
  return { onMouseEnter: go, onFocus: go, onTouchStart: go };
}

/** Focus phases take over the whole desktop — no nav, one job. */
const IMMERSIVE = new Set(['starting', 'focus', 'reflect', 'submitting']);

export default function AppShell() {
  const location = useLocation();
  const outlet = useOutlet();
  const phase = useSessionStore(s => s.phase);
  const onHome = location.pathname === '/dashboard';
  const immersive = onHome && IMMERSIVE.has(phase);
  const [dev] = useState(isDevMode);

  // Once the first screen is up, quietly fetch the other pages' code.
  useEffect(() => preloadAllPages(), []);

  return (
    <div className="h-[100dvh] bg-paper md:p-2.5">
      <div className="relative h-full flex flex-col overflow-hidden md:rounded-[22px] md:border-[3px] md:border-ink">
        <Wallpaper />
        <SessionEngine />

        <MenuBar immersive={immersive} dev={dev} />

        <div className="relative flex-1 min-h-0 flex">
          <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden" id="ff-main">
            {/* The frame stays put; only the page swaps. A quick fade — no
                waiting on the old page to leave — keeps navigation snappy. */}
            <Suspense fallback={<PageSkeleton />}>
              <motion.div
                key={location.pathname}
                className="h-full"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                {outlet}
              </motion.div>
            </Suspense>
          </main>
          {!immersive && <DesktopIcons />}
        </div>

        <AnimatePresence>{!immersive && <MobileDock key="dock" />}</AnimatePresence>
        {!onHome && <MiniTimer />}
      </div>
    </div>
  );
}

// ── Menu bar ─────────────────────────────────────────────────────────────────
function MenuBar({ immersive, dev }: { immersive: boolean; dev: boolean }) {
  const user = useAuthStore(s => s.user);
  const location = useLocation();
  const strict = useSessionStore(s => s.strictMode);
  const now = useNow(15_000);
  const first = user?.name?.split(' ')[0];
  const title = immersive ? 'Focusing — you’ve got this' : `${greeting()}${first ? `, ${first}` : ''}`;

  return (
    <header className="relative z-30 mx-2 mt-2 md:mx-3 md:mt-3 h-12 md:h-11 shrink-0 bg-cream border-[2.5px] border-ink rounded-[12px] flex items-center gap-1 px-2 md:px-2.5">
      <Link to="/dashboard" className="flex items-center gap-2 mr-1 rounded-md" aria-label="FocusForest home">
        <BrandMark size={28} />
        <span className="ff-display font-bold text-[14px] md:hidden">{immersive ? 'Focus' : NAV.find(n => n.to === location.pathname)?.label ?? 'Profile'}</span>
      </Link>

      {!immersive && (
        <nav className="hidden md:flex items-center gap-0.5" aria-label="Main">
          {NAV.map(item => {
            const active = location.pathname.startsWith(item.to);
            return (
              <NavLink key={item.to} to={item.to} {...prefetch(item.to)} className="relative h-8 px-2.5 lg:px-3 inline-flex items-center rounded-md ff-display text-[13px] font-bold hover:bg-teal-soft transition-colors">
                {active && (
                  <motion.span layoutId="menu-active" className="absolute inset-0 bg-teal border-2 border-ink rounded-md" transition={{ type: 'spring', stiffness: 520, damping: 38 }} />
                )}
                <span className="relative">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      )}
      {immersive && strict && (
        <span className="hidden sm:inline-flex ff-chip bg-sage-soft ml-1" title="Leaving this tab for more than 10 seconds withers the session">
          <ShieldCheck size={13} /> Deep Focus
        </span>
      )}

      <div className="absolute left-1/2 -translate-x-1/2 hidden xl:block ff-display text-[13px] pointer-events-none whitespace-nowrap">{title}</div>

      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        {dev && <DevPanel />}
        {!immersive && <StreakChip />}
        <span className="hidden lg:inline ff-display text-[13px] whitespace-nowrap">{dateText(now)}</span>
        <span className="ff-display text-[13px] font-bold tabular-nums whitespace-nowrap px-1">{clockText(now)}</span>
        {!immersive && (
          <Link to="/profile" {...prefetch('/profile')} className="rounded-full ml-0.5" aria-label="Profile">
            <Avatar name={user?.name} url={user?.avatarUrl} size={30} ring={location.pathname === '/profile'} />
          </Link>
        )}
      </div>
    </header>
  );
}

// ── Desktop icons (wide screens) ─────────────────────────────────────────────
function DesktopIcons() {
  const location = useLocation();
  return (
    <aside className="hidden xl:flex relative z-10 w-[112px] shrink-0 flex-col items-center justify-between py-5 pr-2">
      <div className="flex flex-col items-center gap-5">
        <DesktopIcon to="/zen" onPreload={() => preloadRoute('/zen')} label="Zen view" icon={<IconComputer />} />
        <DesktopIcon to="/calendar" onPreload={() => preloadRoute('/calendar')} label="Calendar" icon={<IconFolder />} active={location.pathname === '/calendar'} />
        <DesktopIcon to="/leaderboard" onPreload={() => preloadRoute('/leaderboard')} label="Ranks" icon={<IconGlobe />} active={location.pathname === '/leaderboard'} />
      </div>
      <DesktopIcon to="/profile" onPreload={() => preloadRoute('/profile')} label="Profile" icon={<IconBag />} active={location.pathname === '/profile'} />
    </aside>
  );
}

// ── Mobile dock ──────────────────────────────────────────────────────────────
function MobileDock() {
  const location = useLocation();
  return (
    <motion.nav
      initial={{ y: 90 }}
      animate={{ y: 0 }}
      exit={{ y: 90 }}
      transition={{ type: 'spring', stiffness: 380, damping: 36 }}
      className="md:hidden relative z-30 mx-2 shrink-0 bg-cream border-[2.5px] border-ink rounded-[14px] grid grid-cols-5 p-1"
      style={{ marginBottom: 'max(8px, env(safe-area-inset-bottom))' }}
      aria-label="Main"
    >
      {NAV.map(item => {
        const active = location.pathname.startsWith(item.to);
        const Icon = item.icon;
        return (
          <NavLink key={item.to} to={item.to} {...prefetch(item.to)} className="relative flex flex-col items-center gap-0.5 py-1.5 rounded-[10px]">
            {active && <motion.span layoutId="dock-active" className="absolute inset-0 bg-teal border-2 border-ink rounded-[10px]" transition={{ type: 'spring', stiffness: 520, damping: 38 }} />}
            <Icon size={19} strokeWidth={2.3} className="relative" />
            <span className="relative ff-display text-[10px] font-bold">{item.label}</span>
          </NavLink>
        );
      })}
    </motion.nav>
  );
}

/** Floating timer when a session or break is running and you're elsewhere. */
function MiniTimer() {
  const phase = useSessionStore(s => s.phase);
  const deadline = useSessionStore(s => s.deadline);
  const left = useCountdown(deadline);
  const running = phase === 'focus' || phase === 'break' || phase === 'longBreak';

  return (
    <AnimatePresence>
      {running && left !== null && (
        <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} className="absolute z-40 right-3 bottom-[84px] md:bottom-5 md:right-5">
          <Link to="/dashboard" className={cx('ff-btn ff-btn-md', phase === 'focus' ? 'ff-btn-primary' : 'ff-btn-gold')}>
            {phase === 'focus' ? <Timer size={18} /> : <Coffee size={18} />}
            <span className="tabular-nums">{formatClock(left)}</span>
            <span className="text-[11px] opacity-80">{phase === 'focus' ? 'focus' : 'break'}</span>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
