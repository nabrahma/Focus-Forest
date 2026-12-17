import LofiKey, { NowPlaying } from '../LofiKey';
import { Suspense, useEffect, useState, type CSSProperties } from 'react';
import { motion } from 'framer-motion';
import { Link, NavLink, useLocation, useOutlet } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useSessionStore } from '../../stores/sessionStore';
import { useCountdown } from '../../hooks/useCountdown';
import { useMyIsland, useTreeToday } from '../../hooks/useForestData';
import { POINTS_PER_TREE, formatClock, stageName } from '../../lib/forest';
import { CATALOG } from '../../../../src/shared/island';
import { Avatar, Meter, cx } from '../ui';
import Sprite from '../pixel/Sprite';
import { drawNavIcon, type NavIconName } from '../../world/icons';
import SessionEngine from '../session/SessionEngine';
import { BrandMark, StreakChip, Wordmark } from './Brand';
import DevPanel from './DevPanel';
import { GrowthGuideHost } from '../garden/GrowthGuide';
import PageSkeleton from './PageSkeleton';
import { preloadAllPages, preloadRoute } from '../../routes';
import { isDevMode } from '../../dev/devMode';
import { isGuest } from '../../lib/guest';

/** The whole app: four places, nothing else. */
export const NAV: { to: string; label: string; icon: NavIconName; end?: boolean }[] = [
  { to: '/', label: 'Focus', icon: 'timer', end: true },
  { to: '/forest', label: 'Forest', icon: 'forest' },
  { to: '/ranks', label: 'Ranks', icon: 'ranks' },
  { to: '/me', label: 'Me', icon: 'me' },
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
    '--ff-top': immersive ? '0px' : '76px',
    '--ff-bottom': immersive ? '0px' : 'var(--ff-bottom-nav)',
  } as CSSProperties;

  return (
    <div className="min-h-[100dvh] flex flex-col [--ff-bottom-nav:calc(71px+env(safe-area-inset-bottom))] md:[--ff-bottom-nav:39px]" style={chrome}>
      <SessionEngine />
      <GrowthGuideHost />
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

/**
 * The console strip: the stopwatch medallion and wordmark, the four places as
 * keys in a dark tray (the current one pressed in and lit), then the streak
 * flame and you.
 */
function TopBar({ dev }: { dev: boolean }) {
  const user = useAuthStore(s => s.user);
  return (
    <header className="sticky top-0 z-40 bg-paper border-b-[3px] border-ink shadow-[0_3px_0_0_#84EE3E]">
      <div className="mx-auto max-w-[1400px] h-[73px] px-3 sm:px-5 flex items-center gap-4">
        <Link to="/" className="group flex items-center gap-3 shrink-0" aria-label="FocusForest home">
          <BrandMark size={64} className="transition-transform duration-100 group-hover:-rotate-6" />
          <span className="hidden sm:inline">
            <Wordmark size={24} tagline />
          </span>
        </Link>

        <nav className="hidden md:flex ff-keys mx-auto" aria-label="Main">
          {NAV.map(item => (
            <NavLink key={item.to} to={item.to} end={item.end} {...prefetch(item.to)} className="ff-key">
              <Sprite buf={drawNavIcon(item.icon)} scale={2} className="-my-1" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto md:ml-0 flex items-center gap-2.5">
          {dev && <DevPanel />}
          <LofiKey compact={false} className="hidden sm:inline-flex" />
          <LofiKey compact className="sm:hidden" />
          <StreakChip className="border-[3px] border-ink shadow-hard-sm" />
          {isGuest() && (
            <Link to="/signup" className="ff-btn ff-btn-primary ff-btn-sm whitespace-nowrap" title="Make an account to keep your island on every device">
              <span className="sm:hidden">Save</span>
              <span className="max-sm:hidden">Save your island</span>
            </Link>
          )}
          <Link to="/me" {...prefetch('/me')} className="hidden md:inline-flex border-[3px] border-ink shadow-hard-sm hover:-translate-y-px transition-transform" aria-label="Your profile">
            <Avatar name={user?.name} url={user?.avatarUrl} size={44} />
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
  const { data: island } = useMyIsland();
  const progress = Math.min(1, (today?.stageProgress ?? today?.stage ?? 0) / POINTS_PER_TREE);
  const balance = island?.leaves.balance ?? null;
  // the next landmark worth saving for, or the best one you can already afford
  const landmarks = CATALOG.filter(c => c.landmark);
  const affordable = balance === null ? [] : landmarks.filter(c => c.cost <= balance);
  const goal = balance === null ? null : landmarks.find(c => c.cost > balance);
  return (
    <footer className="hidden md:block fixed bottom-0 inset-x-0 z-30 bg-lime border-t-[3px] border-ink">
      <div className="mx-auto max-w-[1400px] h-9 px-5 flex items-center gap-4 text-[15px]">
        <span className="whitespace-nowrap">Today’s tree · {stageName(Math.min(4, Math.floor(today?.stageProgress ?? today?.stage ?? 0)))}</span>
        <Meter value={progress} segments={10} className="!p-[2px] !border-2 [&>span]:!h-2.5 [&>span]:!w-3" label="Today's growth" />
        <span className="ff-num text-cobalt">{Math.round(progress * 100)}%</span>
        <NowPlaying className="text-ink-soft max-w-[320px]" />
        {balance !== null && (
          <Link to="/forest" className="ml-auto flex items-center gap-2 text-ink-soft truncate hover:text-ink">
            <Sprite buf={drawNavIcon('leaf')} scale={1} />
            <span className="ff-num text-[16px] text-ink">{balance}</span>
            <span className="truncate">
              {goal ? (
                <>
                  leaves · <b className="font-normal text-cobalt">{goal.cost - balance} more</b> for a {goal.name.toLowerCase()}
                </>
              ) : (
                'leaves'
              )}
              {affordable.length > 0 && <> · you can build a <b className="font-normal text-cobalt">{affordable[affordable.length - 1].name.toLowerCase()}</b></>}
            </span>
          </Link>
        )}
      </div>
    </footer>
  );
}

/** Phones: a thumb-reach tray of the same keys. */
function BottomNav() {
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-ink border-t-[3px] border-ink pb-[env(safe-area-inset-bottom)]" aria-label="Main">
      <div className="grid grid-cols-4 gap-[3px] p-[3px] h-[68px]">
        {NAV.map(item => (
          <NavLink key={item.to} to={item.to} end={item.end} {...prefetch(item.to)} className="ff-key !h-full !px-0 !gap-0.5 flex-col justify-center">
            <Sprite buf={drawNavIcon(item.icon)} scale={2} className="-my-1" />
            <span className="text-[13px] leading-none">{item.label}</span>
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
