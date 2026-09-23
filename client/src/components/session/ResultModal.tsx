import { motion } from 'framer-motion';
import { Flame, Sparkles } from 'lucide-react';
import { Button, Chip, Modal, StageBar } from '../ui';
import { Landscape } from '../retro';
import Tree from '../forest/Tree';
import { LeafBurst } from '../forest/Ambient';
import { useSessionStore } from '../../stores/sessionStore';
import { dismissResult, endSet } from '../../lib/sessionEngine';
import { stageName, POINTS_PER_TREE } from '../../lib/forest';

/**
 * Growth reveal — shown after every logged session. The tree grows in place,
 * the stage bar fills from before → after, and milestones get a celebration.
 * The break has already started underneath; closing this reveals it.
 */
export default function ResultModal() {
  const result = useSessionStore(s => s.lastResult);
  const phase = useSessionStore(s => s.phase);
  const completedInSet = useSessionStore(s => s.completedInSet);

  if (!result) return <Modal open={false}>{null}</Modal>;

  const { before, after, delta, taskStatus, streak, streakIncreased } = result;
  const stagedUp = after.stage > before.stage;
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
    ? // Stage N+1 needs N+1 cumulative points (PRD 3.4).
      `${(after.stage + 1 - after.stageProgress).toFixed(1)} more growth to reach ${stageName(after.stage + 1)}.`
    : 'Keep going — golden sessions make it shine.';

  return (
    <Modal open onClose={dismissResult} width={520} eyebrow={treeDone ? 'Tree complete' : 'Your tree grew'}>
      <div className="relative flex flex-col items-center text-center">
        <div className="relative w-full rounded-box border-[2.5px] border-ink overflow-hidden">
          <Landscape golden={golden} className="h-[230px]">
            {(stagedUp || golden) && <LeafBurst key={`${after.stageProgress}`} golden={golden} />}
            <motion.div
              className="absolute inset-x-0 bottom-1 flex justify-center"
              initial={{ scale: 0.92 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 16 }}
            >
              <Tree stage={after.stage} glow={after.glowLevel} size={190} growKey={`grow-${after.stage}-${after.stageProgress}`} interactive />
            </motion.div>
          </Landscape>
        </div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="w-full mt-4">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Chip tone={golden ? 'gold' : 'mint'}>
              {golden && <Sparkles size={13} />}+{delta} growth
            </Chip>
            {golden && <Chip tone="neutral">1.5× golden</Chip>}
          </div>
          <h2 className="ff-display text-[23px] font-bold leading-tight">{headline}</h2>
          <p className="text-[13px] text-ink/60 mt-1.5">{sub}</p>

          <div className="mt-4 text-left">
            <div className="flex justify-between ff-label mb-2">
              <span>{stageName(after.stage)}</span>
              <span className="tabular-nums">
                {Math.min(after.stageProgress, POINTS_PER_TREE).toFixed(1)} / {POINTS_PER_TREE}.0
                {after.stageProgress > POINTS_PER_TREE && ` · +${(after.stageProgress - POINTS_PER_TREE).toFixed(1)} bonus`}
              </span>
            </div>
            <StageBar value={after.stageProgress} golden={after.glowLevel >= 4} />
          </div>

          {streakIncreased && (
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.6, type: 'spring', stiffness: 400, damping: 18 }}
              className="mt-4 inline-flex items-center gap-2 rounded-box border-[2.5px] border-ink bg-mustard-soft px-4 py-2 shadow-neo-sm"
            >
              <Flame size={20} className="ff-flame" fill="#EE7B4E" />
              <span className="ff-display font-bold">{streak}-day streak</span>
            </motion.div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
            <Button size="lg" onClick={dismissResult} block>
              {longBreak ? 'Start long break' : 'Take a break'}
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
          {!longBreak && completedInSet > 0 && (
            <p className="text-[12px] text-ink/60 mt-3">Session {completedInSet} of 4 in this set · a long break comes after the 4th</p>
          )}
        </motion.div>
      </div>
    </Modal>
  );
}
