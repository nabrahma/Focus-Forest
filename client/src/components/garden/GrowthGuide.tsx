import { useEffect, useState } from 'react';
import { Modal } from '../ui';
import PixelTree from '../pixel/PixelTree';
import Sprite from '../pixel/Sprite';
import { drawNavIcon } from '../../world/icons';
import { POINTS_PER_TREE, STAGE_NAMES, growthPreview } from '../../lib/forest';
import { useIsMobile } from '../../hooks/useIsMobile';
import { LEAVES_FULL_TREE } from '../../../../src/shared/island';
import { Pin } from '../pixel/Decor';

/**
 * "How growing works": the point system on one card, with the five stages
 * drawn by the game's own tree art. New players get it once at the end of the
 * first lesson; anyone can reopen it (timer panel, session result, Me page).
 */
const OPEN_EVENT = 'ff-growth-guide';

export function openGrowthGuide() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/** Mounted once in the app shell; opens whenever openGrowthGuide() is called. */
export function GrowthGuideHost() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, on);
    return () => window.removeEventListener(OPEN_EVENT, on);
  }, []);
  return <GrowthGuide open={open} onClose={() => setOpen(false)} />;
}

const SESSIONS: [string, number][] = [
  ['Sprint', 15],
  ['Classic', 25],
  ['Deep work', 50],
  ['Flow', 90],
];

export default function GrowthGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const mobile = useIsMobile(640);
  return (
    <Modal open={open} onClose={onClose} icon="sprout" eyebrow="Grandma's cheat sheet" title="How growing works" width={720}>
      <div className="space-y-5">
        {/* the five stages, drawn by the game */}
        <div className="border-[3px] border-ink bg-cobalt bg-[linear-gradient(#84EE3E33_1px,transparent_1px),linear-gradient(90deg,#84EE3E33_1px,transparent_1px)] bg-[length:24px_24px] px-2 pt-2">
          <div className="grid grid-cols-5 items-end">
            {STAGE_NAMES.map((name, k) => (
              <div key={name} className="flex flex-col items-center">
                <PixelTree stage={k} growth={Math.max(0.35, k)} seed={41} species="oak" scale={mobile ? 1 : 2} animated={false} />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-5 border-t-[3px] border-ink -mx-2 bg-paper">
            {STAGE_NAMES.map((name, k) => (
              <div key={name} className="text-center py-1.5 border-r-2 last:border-r-0 border-ink/20">
                <div className="ff-num text-[18px] text-cobalt leading-none">{k}</div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-wide text-ink-muted mt-1">{name}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-x-3 gap-y-6 pt-3">
          <Rule n="1" title="25 minutes of focus = 1 growth">
            Growth is your focused time. {POINTS_PER_TREE} growth makes today's tree a full tree.
            <span className="mt-2 grid grid-cols-4 gap-1">
              {SESSIONS.map(([label, min]) => (
                <span key={min} className="border-2 border-ink bg-paper-2 text-center py-1">
                  <span className="block font-mono text-[10px] text-ink-muted">{min}m</span>
                  <span className="block ff-num text-[15px] text-cobalt">+{growthPreview(min)}</span>
                  <span className="sr-only">{label}</span>
                </span>
              ))}
            </span>
          </Rule>
          <Rule n="2" title="Finish your task: ×1.5 and blossoms">
            Write what you're working on before you start. Mark it done at the end and that session grows 1.5× as much. The more sessions
            you finish, the more your tree blossoms.
          </Rule>
          <Rule n="3" title="It only grows while you stay">
            Give up and the session doesn't count. With Deep Focus on, leaving the app for 10+ seconds wilts the session. The growth you
            already have is never taken away.
          </Rule>
          <Rule n="4" title="One tree a day">
            Every day you focus plants a new tree on your island; a new seed starts at your local midnight. Growth past a full tree shows as a bonus.
          </Rule>
        </div>

        <div className="flex gap-3 items-start border-[3px] border-ink bg-lime-light p-3">
          <Sprite buf={drawNavIcon('leaf')} scale={2} />
          <div>
            <div className="text-[17px] leading-tight">Trees pay leaves. Leaves build your island.</div>
            <p className="mt-1.5 text-[13px] leading-snug text-ink-soft">
              Each day's tree pays 1 leaf per stage, or {LEAVES_FULL_TREE} for a full tree plus 1 per blossom. Spend leaves on lanterns, a well,
              ponds, paths and fences in <b className="font-normal">Forest → Build</b>, and move your trees anywhere. Trees are never spent.
              Keepers visit and like each other's islands; the best of the week top the Islands board.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <Fact icon="flame" title="Streak">
            Any finished session counts the day. Days in a row light lanterns and raise the gate.
          </Fact>
          <Fact icon="ranks" title="Ranks">
            The global board counts your full trees. Squads add up everyone's.
          </Fact>
          <Fact icon="forest" title="Island">
            Your score: trees, species variety and all you build. The grey islands around you are dead; as Mio’s story goes on, some of them come back.
          </Fact>
        </div>
      </div>
    </Modal>
  );
}

const PIN_TONES = ['lime', 'cobalt', 'rose'] as const;

function Rule({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <div className="relative border-[3px] border-ink bg-white/60 p-3">
      <Pin tone={PIN_TONES[(Number(n) - 1) % PIN_TONES.length]} />
      <div className="flex items-center gap-2">
        <span className="w-6 h-6 shrink-0 bg-lime border-2 border-ink flex items-center justify-center ff-num text-[14px]">{n}</span>
        <span className="text-[17px] leading-tight">{title}</span>
      </div>
      <p className="mt-2 text-[13px] leading-snug text-ink-soft">{children}</p>
    </div>
  );
}

function Fact({ icon, title, children }: { icon: 'flame' | 'ranks' | 'forest'; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5 items-start border-[3px] border-ink bg-paper-2 p-2.5">
      <Sprite buf={drawNavIcon(icon)} scale={2} />
      <div>
        <div className="text-[16px] leading-none">{title}</div>
        <p className="mt-1.5 text-[12px] leading-snug text-ink-muted">{children}</p>
      </div>
    </div>
  );
}
