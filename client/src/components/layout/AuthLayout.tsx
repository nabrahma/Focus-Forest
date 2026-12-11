import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import PixelTree from '../pixel/PixelTree';
import { BrandMark, Wordmark } from './Brand';
import { STAGE_NAMES } from '../../lib/forest';

/** The loop the app is about, playing on its own: seed → golden full tree. */
const LOOP: { stage: number; glow: number; hold: number }[] = [
  { stage: 0, glow: 0, hold: 1100 },
  { stage: 1, glow: 0, hold: 1100 },
  { stage: 2, glow: 0, hold: 1100 },
  { stage: 3, glow: 1, hold: 1200 },
  { stage: 4, glow: 2, hold: 1400 },
  { stage: 4, glow: 4, hold: 2600 },
];

function GrowingCard() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setI(n => (n + 1) % LOOP.length), LOOP[i].hold);
    return () => clearTimeout(t);
  }, [i]);
  const step = LOOP[i];
  const name = step.glow >= 3 ? `Golden ${STAGE_NAMES[step.stage]}` : STAGE_NAMES[step.stage];
  return (
    <div className="ff-mint p-4 w-[300px]">
      <div className="flex items-center gap-2 h-5 mb-2.5">
        <span className="ff-stripes text-night-900 h-3 w-14 rounded-[2px]" aria-hidden />
        <span className="font-mono text-[10px] font-bold tracking-[0.14em]">DAY 0001</span>
      </div>
      <div className="ff-screen flex items-end justify-center h-[262px]">
        <PixelTree stage={step.stage} glow={step.glow} scale={4} growKey={i} />
      </div>
      <div className="font-mono text-[10px] font-bold tracking-[0.14em] mt-3">STAGE {step.stage}/4</div>
      <div className="font-pixel font-bold text-[26px] leading-none mt-1">{name}</div>
    </div>
  );
}

export default function AuthLayout({ children }: { children: ReactNode; title?: string }) {
  return (
    <div className="min-h-[100dvh] grid lg:grid-cols-2">
      <aside className="hidden lg:flex flex-col justify-between p-10 border-r-2 border-night-700 bg-night-800/40">
        <Link to="/login" className="flex items-center gap-3" aria-label="FocusForest">
          <BrandMark size={38} />
          <Wordmark size={24} />
        </Link>
        <div className="flex flex-col items-center">
          <GrowingCard />
          <h2 className="ff-h1 text-center mt-10 max-w-[420px]">Focus to grow a tree. One a day.</h2>
          <p className="text-[15px] text-fog-muted text-center mt-3 max-w-[400px]">
            Pomodoro sessions grow today’s tree. Finish your task and it turns golden. Beat your friends to the biggest forest.
          </p>
        </div>
        <p className="font-mono text-[11px] text-fog-dim">No install · works in your browser</p>
      </aside>

      <main className="flex flex-col items-center justify-center px-5 py-10">
        <Link to="/login" className="lg:hidden flex flex-col items-center gap-4 mb-8" aria-label="FocusForest">
          <PixelTree stage={4} glow={2} scale={2} />
          <Wordmark size={24} />
        </Link>
        <div className="w-full max-w-[420px]">{children}</div>
      </main>
    </div>
  );
}
