import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark, Wordmark } from './Brand';
import { Band } from '../ui';
import WorldView from '../../world/WorldView';
import { demoWorld } from '../../world/demo';
import { Stamp, Tape } from '../pixel/Decor';

/**
 * Sign-in frame. The left half is a living sample island — the thing you are
 * signing up to grow — drawn by the same renderer as the real one.
 */
export default function AuthLayout({ children }: { children: ReactNode; title?: string }) {
  const world = useMemo(() => demoWorld(), []);
  return (
    <div className="min-h-[100dvh] grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <aside className="relative hidden lg:block border-r-[3px] border-ink">
        <WorldView world={world} interactive={false} label="A sample FocusForest island" className="absolute inset-0" insets={{ top: 150, bottom: 60 }} avoid={[{ x: 0, y: 0, w: 4000, h: 190 }, { x: 0, y: -85, w: 340, h: 85 }]} />
        <div className="absolute top-8 left-8 right-8 ff-panel">
          <Tape />
          <div className="flex items-start justify-between gap-4 px-5 pt-3 pb-2.5">
            <div>
              <div className="ff-title !text-[46px]">Forest mode</div>
              <div className="text-[18px] mt-1 text-ink-soft">focus timer · pixel world · leaderboards</div>
            </div>
            <Stamp icon="forest" tone="lime" scale={3} tilt={5} className="-mb-2" />
          </div>
          <Band className="!text-[18px]">25 min + you = one more tree on your island</Band>
        </div>
        <div className="absolute bottom-6 left-6 ff-widget px-3 py-2 shadow-hard text-[15px]">no install · works in your browser</div>
      </aside>

      <main className="flex flex-col items-center justify-center px-5 py-10">
        <Link to="/login" className="flex items-center gap-3 mb-8" aria-label="FocusForest">
          <BrandMark size={40} />
          <Wordmark size={28} />
        </Link>
        <div className="w-full max-w-[440px]">{children}</div>
      </main>
    </div>
  );
}
