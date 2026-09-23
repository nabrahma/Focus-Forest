import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Tree from '../forest/Tree';
import TreeGlyph from '../forest/TreeGlyph';
import { FallingLeaves } from '../forest/Ambient';
import { BrandMark } from './Brand';
import { Landscape, Wallpaper, Window, clockText, dateText, useNow } from '../retro';
import { STAGE_NAMES } from '../../lib/forest';
import { cx } from '../ui';

// Seed → Full tree, then the golden version — the whole product in one loop.
const LOOP: { stage: number; glow: number; hold: number }[] = [
  { stage: 0, glow: 0, hold: 1300 },
  { stage: 1, glow: 0, hold: 1300 },
  { stage: 2, glow: 1, hold: 1300 },
  { stage: 3, glow: 2, hold: 1400 },
  { stage: 4, glow: 3, hold: 1500 },
  { stage: 4, glow: 4, hold: 2800 },
];

function GrowingTree({ className }: { className?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setI(n => (n + 1) % LOOP.length), LOOP[i].hold);
    return () => clearTimeout(t);
  }, [i]);
  const step = LOOP[i];
  return (
    <div className="relative flex flex-col items-center h-full">
      <Tree stage={step.stage} glow={step.glow} size={300} growKey={step.stage} interactive className={cx('w-auto', className)} />
      <AnimatePresence mode="wait">
        <motion.span
          key={`${step.stage}-${step.glow}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          className="ff-chip bg-cream -mt-1 shadow-neo-sm"
        >
          {step.glow === 4 ? '✦ Golden full tree' : STAGE_NAMES[step.stage]}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

const WEEK = [
  { stage: 4, glowLevel: 4, totalSessions: 4 },
  { stage: 3, glowLevel: 1, totalSessions: 3 },
  { stage: 4, glowLevel: 2, totalSessions: 4 },
  { stage: 2, glowLevel: 0, totalSessions: 2 },
  { stage: 4, glowLevel: 3, totalSessions: 5 },
  { stage: 1, glowLevel: 0, totalSessions: 1 },
  { stage: 3, glowLevel: 4, totalSessions: 3 },
];

const TAGS = ['One tree a day', 'Finish tasks, earn gold', 'Grow with friends'];

/** Login / signup frame: the desktop, a riso hero window and the form window. */
export default function AuthLayout({ children, title }: { children: ReactNode; title: string }) {
  const now = useNow(15_000);
  const { pathname, state } = useLocation();

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] bg-paper md:p-2.5">
      <div className="relative min-h-[100dvh] md:min-h-[calc(100dvh-20px)] lg:min-h-0 lg:h-full flex flex-col overflow-hidden md:rounded-[22px] md:border-[3px] md:border-ink">
        <Wallpaper />

        {/* Menu bar */}
        <header className="relative z-20 mx-2 mt-2 md:mx-3 md:mt-3 h-11 shrink-0 bg-cream border-[2.5px] border-ink rounded-[12px] flex items-center gap-1 px-2.5">
          <Link to="/login" className="flex items-center gap-2 mr-2" aria-label="FocusForest">
            <BrandMark size={28} />
            <span className="ff-display font-bold text-[14px]">FocusForest</span>
          </Link>
          <nav className="hidden sm:flex items-center gap-0.5">
            {[
              { to: '/login', label: 'Log in' },
              { to: '/signup', label: 'Sign up' },
            ].map(l => (
              <Link key={l.to} to={l.to} state={state} className="relative h-8 px-3 inline-flex items-center rounded-md ff-display text-[13px] font-bold hover:bg-teal-soft">
                {pathname === l.to && <motion.span layoutId="auth-tab" className="absolute inset-0 bg-teal border-2 border-ink rounded-md" />}
                <span className="relative">{l.label}</span>
              </Link>
            ))}
          </nav>
          <div className="absolute left-1/2 -translate-x-1/2 hidden lg:block ff-display text-[13px] pointer-events-none">{pathname === '/signup' ? 'Create your forest' : 'Welcome back'}</div>
          <div className="ml-auto flex items-center gap-3 ff-display text-[13px]">
            <span className="hidden md:inline">{dateText(now)}</span>
            <span className="font-bold tabular-nums">{clockText(now)}</span>
          </div>
        </header>

        <div className="relative flex-1 min-h-0 grid lg:grid-cols-[1.12fr_1fr] gap-3 sm:gap-4 lg:gap-8 p-3 sm:p-5 lg:p-7 xl:px-10 items-stretch">
          {/* Hero — full window on desktop, a short banner on phones */}
          <Window title="FocusForest" className="min-h-[128px] h-[17dvh] sm:h-[26dvh] lg:h-auto" bodyClassName="rounded-b-[11px] overflow-hidden">
            <Landscape accentTree className="h-full">
              <FallingLeaves count={8} />
              {/* Welcome card */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25, duration: 0.5 }}
                className="hidden lg:block absolute left-6 top-6 xl:left-8 xl:top-8 ff-card px-5 py-4 max-w-[400px]"
              >
                <h1 className="ff-display font-bold text-[26px] xl:text-[30px] leading-[1.12]">Every focused minute grows your forest.</h1>
                <div className="flex flex-wrap gap-2 mt-4">
                  {TAGS.map(t => (
                    <span key={t} className="ff-chip bg-cream">{t}</span>
                  ))}
                </div>
              </motion.div>

              {/* A week of showing up */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.45, duration: 0.5 }}
                className="hidden xl:block absolute right-6 top-6 ff-card px-3.5 py-3"
              >
                <div className="ff-label mb-2">A week of showing up</div>
                <div className="flex gap-1">
                  {WEEK.map((d, i) => (
                    <motion.span key={i} initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.6 + i * 0.08, type: 'spring', stiffness: 420, damping: 20 }}>
                      <TreeGlyph day={d} size={24} />
                    </motion.span>
                  ))}
                </div>
              </motion.div>

              <div className="absolute inset-x-0 bottom-[3%] lg:bottom-[5%] flex justify-center h-[82%] lg:h-[58%]">
                <GrowingTree className="h-[calc(100%-26px)]" />
              </div>
            </Landscape>
          </Window>

          {/* Form */}
          <div className="flex items-start lg:items-center justify-center min-h-0">
            <Window title={title} delay={0.1} className="w-full max-w-[480px]" bodyClassName="px-4 py-4 sm:p-7">
              {children}
            </Window>
          </div>
        </div>
      </div>
    </div>
  );
}
