import { motion } from 'framer-motion';
import { Button, Chip, Modal, StageBar } from '../ui';
import PixelTree from '../pixel/PixelTree';
import PixelIcon from '../pixel/PixelIcon';
import { useSessionStore } from '../../stores/sessionStore';
import { dismissResult, endSet } from '../../lib/sessionEngine';
import { stageName, POINTS_PER_TREE } from '../../lib/forest';

/**
 * Growth reveal — shown after every logged session. The tree pops into its new
 * stage, the growth bar fills, and milestones get their moment.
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
    ? `${(after.stage + 1 - after.stageProgress).toFixed(1)} more growth to reach ${stageName(after.stage + 1)}.`
    : 'Keep going — golden sessions make it shine.';

  return (
    <Modal open onClose={dismissResult} width={480} eyebrow={treeDone ? 'Tree complete' : `Session ${completedInSet || 4} of 4`}>
      <div className="flex flex-col items-center text-center">
        <div className="ff-screen w-full flex items-end justify-center h-[218px]">
          <PixelTree stage={after.stage} glow={after.glowLevel} scale={3} growKey={`grow-${after.stage}-${after.stageProgress}`} />
          {(stagedUp || golden) && <GrowthFloat label={`+${delta}`} golden={golden} />}
        </div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="w-full mt-5">
          <div className="flex items-center justify-center gap-2 mb-3">
            <Chip tone={golden ? 'gold' : 'mint'}>+{delta} growth</Chip>
            {golden && <Chip tone="gold">1.5× golden</Chip>}
          </div>
          <h2 className="ff-h2 text-[26px]">{headline}</h2>
          <p className="text-[14px] text-fog-muted mt-2">{sub}</p>

          <div className="mt-5 text-left">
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
              transition={{ delay: 0.5, type: 'spring', stiffness: 400, damping: 18 }}
              className="mt-5 inline-flex items-center gap-2 rounded-px border-2 border-ember/60 bg-ember/10 px-4 py-2"
            >
              <PixelIcon name="flame" scale={2} className="text-ember ff-flame" />
              <span className="font-pixel font-semibold text-[18px] text-fog">{streak}-day streak</span>
            </motion.div>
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
    <span className={`absolute left-1/2 -translate-x-1/2 top-10 ff-rise font-pixel font-bold text-[28px] ${golden ? 'text-gold-soft' : 'text-night-900'}`} style={{ animationDelay: '0.35s' }}>
      {label}
    </span>
  );
}
