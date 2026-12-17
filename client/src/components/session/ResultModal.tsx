import { useState } from 'react';
import { motion } from 'framer-motion';
import { Bell } from 'lucide-react';
import { alertsSupported, askForAlerts } from '../../lib/presence';
import { Button, Chip, Modal, StageBar } from '../ui';
import PixelTree from '../pixel/PixelTree';
import PixelIcon from '../pixel/PixelIcon';
import { useSessionStore } from '../../stores/sessionStore';
import { dismissResult, endSet } from '../../lib/sessionEngine';
import { stageName, POINTS_PER_TREE, todayStr } from '../../lib/forest';
import { useAuthStore } from '../../stores/authStore';
import { speciesOf } from '../../world/world';
import { hashStr } from '../../world/art';
import { openGrowthGuide } from '../garden/GrowthGuide';
import { leavesForDay } from '../../../../src/shared/island';
import Sprite from '../pixel/Sprite';
import { drawNavIcon } from '../../world/icons';

/**
 * Growth reveal — shown after every logged session. The tree pops into its new
 * stage, the growth bar fills, and milestones get their moment.
 * The break has already started underneath; closing this reveals it.
 */
export default function ResultModal() {
  const result = useSessionStore(s => s.lastResult);
  const phase = useSessionStore(s => s.phase);
  const completedInSet = useSessionStore(s => s.completedInSet);
  const userId = useAuthStore(s => s.user?.id ?? 'guest');
  const [alerts, setAlerts] = useState(() => (alertsSupported() ? Notification.permission : 'denied'));
  const parked = useSessionStore(s => s.parked);
  const setParked = (p: string[]) => useSessionStore.getState().set({ parked: p });

  if (!result) return <Modal open={false}>{null}</Modal>;

  const { before, after, delta, taskStatus, streak, streakIncreased } = result;
  const stagedUp = after.stage > before.stage;
  // what this session added to today's tree's pay in leaves (spent in Forest → Build)
  // a day pays nothing until its first session, then climbs with each stage
  const leaves = leavesForDay(after.stage, after.glowLevel) - (before.stageProgress > 0 ? leavesForDay(before.stage, before.glowLevel) : 0);
  const treeDone = after.stage >= 4 && before.stage < 4;
  const golden = taskStatus === 'completed';
  const longBreak = phase === 'longBreak';

  const headline = treeDone
    ? 'Daily tree complete!'
    : stagedUp
    ? `It grew into a ${stageName(after.stage)}!`
    : golden
    ? 'Golden effort!'
    : 'Your tree grew';
  const sub = treeDone
    ? 'Daily goal met. Everything else today makes it glow brighter.'
    : after.stage < 4
    ? `${(after.stage + 1 - after.stageProgress).toFixed(1)} more growth to reach ${stageName(after.stage + 1)}.`
    : 'Keep going: every finished task makes it bloom.';

  return (
    <Modal open onClose={dismissResult} icon={treeDone ? 'forest' : 'sprout'} width={480} eyebrow={treeDone ? 'Tree complete' : `Session ${completedInSet || 4} of 4`} title={headline}>
      <div className="flex flex-col items-center text-center">
        <div className="relative ff-grid border-[3px] border-ink w-full flex items-end justify-center h-[214px]">
          <PixelTree
            stage={after.stage}
            growth={Math.min(4, Math.max(0.35, after.stageProgress))}
            seed={hashStr(todayStr()) % 997}
            glow={after.glowLevel}
            species={speciesOf({ date: todayStr(), species: result.species }, hashStr(userId))}
            scale={3}
            growKey={`grow-${after.stage}-${after.stageProgress}`}
          />
          {(stagedUp || golden) && <GrowthFloat label={`+${delta}`} golden={golden} />}
        </div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="w-full mt-5">
          <div className="flex items-center justify-center gap-2 mb-3">
            <Chip tone="lime">+{delta} growth</Chip>
            {leaves > 0 && (
              <Chip tone="neutral">
                <Sprite buf={drawNavIcon('leaf')} scale={1} className="-my-1 mr-1" />+{leaves} leaves
              </Chip>
            )}
            {golden && <Chip tone="cobalt">Task done · bloom</Chip>}
          </div>
          <p className="text-[16px] text-ink-soft">{sub}</p>

          <div className="mt-5 text-left">
            <div className="flex justify-between ff-label mb-2">
              <span>{stageName(after.stage)}</span>
              <span className="tabular-nums">
                {Math.min(after.stageProgress, POINTS_PER_TREE).toFixed(1)} / {POINTS_PER_TREE}.0
                {after.stageProgress > POINTS_PER_TREE && ` · +${(after.stageProgress - POINTS_PER_TREE).toFixed(1)} bonus`}
              </span>
            </div>
            <StageBar value={after.stageProgress} />
            <button type="button" onClick={openGrowthGuide} className="ff-link text-[13px]! mt-2">
              How growing works ?
            </button>
          </div>

          {streakIncreased && (
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.5, type: 'spring', stiffness: 400, damping: 18 }}
              className="mt-5 inline-flex items-center gap-2 border-[3px] border-ink bg-cobalt text-paper px-4 py-2 shadow-hard-sm"
            >
              <PixelIcon name="flame" scale={2} className="text-lime" />
              <span className="text-[20px]">{streak}-day streak</span>
            </motion.div>
          )}

          {parked.length > 0 && (
            <div className="mt-5 text-left border-[3px] border-dashed border-ink bg-paper-2 p-3">
              <div className="flex items-center justify-between">
                <span className="ff-label">Parked during focus</span>
                <button type="button" className="ff-link text-[13px]!" onClick={() => setParked([])}>
                  Clear
                </button>
              </div>
              <ul className="mt-2 space-y-1 text-[15px]">
                {parked.map((t, k) => (
                  <li key={k}>· {t}</li>
                ))}
              </ul>
            </div>
          )}

          {alerts === 'default' && (
            <button
              type="button"
              onClick={() => void askForAlerts().then(ok => setAlerts(ok ? 'granted' : 'denied'))}
              className="mt-5 w-full flex items-center justify-center gap-2 border-2 border-dashed border-ink px-3 py-2 text-[14px] hover:bg-lime-light"
            >
              <Bell size={15} /> Chime and notify me when a session or break ends
            </button>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-6">
            <Button size="lg" onClick={dismissResult} block>
              {longBreak ? 'Long break' : 'Take a break'}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              block
              onClick={() => {
                endSet();
                dismissResult();
              }}
            >
              Stop for now
            </Button>
          </div>
        </motion.div>
      </div>
    </Modal>
  );
}

/** "+1.5" that floats up out of the tree. */
function GrowthFloat({ label, golden }: { label: string; golden: boolean }) {
  return (
    <span className={`absolute left-1/2 -translate-x-1/2 top-10 ff-rise font-dot text-[32px] [text-shadow:3px_3px_0_#0D0D14] ${golden ? 'text-lime' : 'text-paper'}`} style={{ animationDelay: '0.35s' }}>
      {label}
    </span>
  );
}
