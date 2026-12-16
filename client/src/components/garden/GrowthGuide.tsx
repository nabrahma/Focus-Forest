import { useEffect, useState } from 'react';
import { Modal, cx } from '../ui';
import PixelTree from '../pixel/PixelTree';
import Sprite from '../pixel/Sprite';
import { type NavIconName, drawNavIcon } from '../../world/icons';
import { POINTS_PER_TREE, STAGE_NAMES, growthPreview } from '../../lib/forest';
import { useIsMobile } from '../../hooks/useIsMobile';
import { LEAVES_FULL_TREE } from '../../../../src/shared/island';

/**
 * "How growing works": the point system on one screen, with the five stages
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

/**
 * Everything on one screen, phone included: the five stages, what a session
 * gives, four rules as tickets and four quick facts. No scrolling.
 */
export default function GrowthGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const mobile = useIsMobile(640);
  return (
    <Modal open={open} onClose={onClose} icon="sprout" eyebrow="Grandma's cheat sheet" title="How growing works" width={900}>
      <div className="space-y-2.5 sm:space-y-4 -my-2 -mx-1 sm:mx-0">
        {/* the five stages, drawn by the game, and what one session gives */}
        <div className="border-[3px] border-ink shadow-hard-sm">
          <div className="bg-cobalt bg-[linear-gradient(#84EE3E33_1px,transparent_1px),linear-gradient(90deg,#84EE3E33_1px,transparent_1px)] bg-[length:24px_24px] px-2 pt-1.5">
            <div className="grid grid-cols-5 items-end">
              {STAGE_NAMES.map((name, k) => (
                <div key={name} className="flex flex-col items-center">
                  <PixelTree stage={k} growth={Math.max(0.35, k)} seed={41} species="oak" scale={mobile ? 1 : 2} animated={false} />
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-5 border-t-[3px] border-ink bg-paper">
            {STAGE_NAMES.map((name, k) => (
              <div key={name} className="text-center py-1 sm:py-1.5 border-r-2 last:border-r-0 border-ink/20">
                <span className="ff-num text-[15px] sm:text-[18px] text-cobalt leading-none max-sm:[@media(max-height:760px)]:hidden">{k}</span>
                <span className="block font-mono text-[11px] sm:text-[11px] font-bold uppercase tracking-wide text-ink-muted mt-0.5 truncate px-0.5">{name}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 sm:gap-3 border-t-[3px] border-ink bg-lime-light px-2 sm:px-3 py-1.5">
            <span className="ff-label shrink-0 max-sm:hidden">One session</span>
            <span className="ff-label shrink-0 sm:hidden">Gives</span>
            <span className="grid grid-cols-4 gap-1 sm:gap-2 flex-1">
              {SESSIONS.map(([label, min]) => (
                <span key={min} className="border-2 border-ink bg-paper flex items-baseline justify-center gap-1 sm:gap-1.5 py-0.5">
                  <span className="font-mono text-[11px] text-ink-muted">{min}m</span>
                  <span className="ff-num text-[14px] sm:text-[16px] text-cobalt leading-none">+{growthPreview(min)}</span>
                  <span className="sr-only">{label}</span>
                </span>
              ))}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 sm:gap-3">
          <Ticket icon="timer" value="+1" unit="per 25 min" title="Focus grows it" tone="cobalt">
            {POINTS_PER_TREE} growth makes today's tree a full tree.
          </Ticket>
          <Ticket icon="star" value="Bloom" unit="task done" title="Finish your task" tone="lime">
            Name it first, tick it when done. Your tree blooms; growth stays honest.
          </Ticket>
          <Ticket icon="wilt" value="10s" unit="away = wilt" title="Stay to grow" tone="rose">
            Give up and it won't count. In Deep Focus, leaving 10s wilts it.
          </Ticket>
          <Ticket icon="cal" value="1" unit="tree a day" title="One tree a day" tone="paper">
            A new seed each midnight. Extra growth is a bonus.
          </Ticket>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-[2px] border-[3px] border-ink bg-ink/20">
          <Fact icon="leaf" title="Leaves" short="Trees pay them; build with them.">
            1 a stage, {LEAVES_FULL_TREE} a full tree, +1 a bloom. Build with them in Forest.
          </Fact>
          <Fact icon="flame" title="Streak" short="Any session counts the day.">
            Any finished session counts the day. Keep the days in a row.
          </Fact>
          <Fact icon="ranks" title="Ranks" short="Full trees. Squads add up.">
            Full trees rank you. Squads add theirs up.
          </Fact>
          <Fact icon="forest" title="Island" short="Grey islands wake with the story.">
            Trees, variety and builds. Grey islands wake with Mio's story.
          </Fact>
        </div>
      </div>
    </Modal>
  );
}

const TONES = {
  cobalt: 'bg-cobalt text-paper',
  lime: 'bg-lime text-ink',
  rose: 'bg-[#FF6FA6] text-ink',
  paper: 'bg-paper-3 text-ink',
} as const;

/**
 * A rule as a ticket: the number that matters on a coloured stub, torn off
 * along a perforation from the rule itself. Stub on top on wide screens,
 * on the left on phones.
 */
function Ticket({ icon, value, unit, title, tone, children }: { icon: NavIconName; value: string; unit: string; title: string; tone: keyof typeof TONES; children: React.ReactNode }) {
  return (
    <div className="flex sm:flex-col border-[3px] border-ink bg-white/70 shadow-hard-sm">
      <div className={cx('relative shrink-0 flex items-center gap-2 px-2.5 py-2 max-sm:w-[84px] max-[380px]:w-[72px] max-sm:flex-col max-sm:justify-center max-sm:gap-0.5 max-sm:text-center', TONES[tone])}>
        <Sprite buf={drawNavIcon(icon)} scale={2} className="max-sm:hidden" />
        <span className="flex flex-col leading-none">
          <span className="ff-num text-[21px] sm:text-[28px]">{value}</span>
          <span className="font-mono text-[11px] sm:text-[11px] font-bold uppercase tracking-wide opacity-80 mt-1">{unit}</span>
        </span>
        {/* the perforation */}
        <span aria-hidden className="absolute max-sm:right-[-3px] max-sm:top-1 max-sm:bottom-1 max-sm:border-r-[3px] sm:left-1 sm:right-1 sm:bottom-[-3px] sm:border-b-[3px] border-dotted border-ink" />
      </div>
      <div className="px-2.5 py-1.5 sm:py-2 sm:pt-2.5 min-w-0">
        <div className="text-[15px] sm:text-[17px] leading-tight">{title}</div>
        <p className="mt-0.5 sm:mt-1 text-[11.5px] sm:text-[12.5px] leading-snug text-ink-soft">{children}</p>
      </div>
    </div>
  );
}

/** A quick fact; phones get the one-line version. */
function Fact({ icon, title, short, children }: { icon: NavIconName; title: string; short: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2 items-start bg-paper-2 px-2 py-1.5 sm:p-2.5">
      <Sprite buf={drawNavIcon(icon)} scale={1} className="shrink-0 mt-0.5" />
      <div className="min-w-0">
        <div className="text-[14px] sm:text-[15px] leading-none">{title}</div>
        <p className="mt-1 text-[11px] leading-snug text-ink-muted sm:hidden">{short}</p>
        <p className="mt-1 text-[12px] leading-snug text-ink-muted max-sm:hidden">{children}</p>
      </div>
    </div>
  );
}
