import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, CornerDownRight } from 'lucide-react';
import { Button, Modal, Spinner, cx } from '../ui';
import { useSessionStore } from '../../stores/sessionStore';
import { submitSession } from '../../lib/sessionEngine';
import { growthPreview, variantLabel } from '../../lib/forest';

/**
 * The honest-reflection popup (PRD 2 / 3.3): did you actually finish what you
 * planned? Both answers grow the tree exactly the same (growth pays for time,
 * not for a tick), so there's nothing to gain from fibbing. "Done" makes the
 * tree bloom; "Carry forward" moves the task into the next session.
 */
export default function ReflectionModal() {
  const phase = useSessionStore(s => s.phase);
  const taskText = useSessionStore(s => s.taskText);
  const focusMinutes = useSessionStore(s => s.focusMinutes);
  const variant = useSessionStore(s => s.variant);
  const [choice, setChoice] = useState<'completed' | 'carried' | 'none' | null>(null);

  const open = phase === 'reflect' || phase === 'submitting';
  const busy = phase === 'submitting';

  const pick = async (status: 'completed' | 'carried' | 'none') => {
    setChoice(status);
    await submitSession(status);
    setChoice(null);
  };

  return (
    <Modal open={open} dismissible={false} icon="star" width={560} eyebrow={`${variantLabel(variant)} · ${focusMinutes} min`} title="Session complete!">
      {taskText ? (
        <>
          <div className="relative border-[3px] border-ink bg-lime px-4 py-3 mb-5">
            <div className="ff-label mb-2">Your task</div>
            <p className="text-[21px] leading-snug wrap-break-word text-cobalt">{taskText}</p>
          </div>
          <p className="text-[18px] mb-3">Did you finish what you planned?</p>

          <div className="grid sm:grid-cols-2 gap-3">
            <ChoiceCard
              onClick={() => pick('completed')}
              disabled={busy}
              loading={busy && choice === 'completed'}
              golden
              icon={<Check size={22} strokeWidth={3} />}
              title="Done"
              body="Task complete. Your tree blooms."
              growth={growthPreview(focusMinutes, 'completed')}
              multiplier="+ bloom"
            />
            <ChoiceCard
              onClick={() => pick('carried')}
              disabled={busy}
              loading={busy && choice === 'carried'}
              icon={<CornerDownRight size={22} strokeWidth={3} />}
              title="Carry forward"
              body="Not yet. It moves into your next session."
              growth={growthPreview(focusMinutes, 'carried')}
              multiplier="same growth"
            />
          </div>
          <p className="text-[14px] text-ink-muted mt-4 text-center">Both grow your tree the same. Honest answers only make it truer.</p>
        </>
      ) : (
        <>
          <p className="text-[17px] text-ink-soft mb-5">
            {focusMinutes} focused minutes, worth <b className="font-normal text-cobalt">+{growthPreview(focusMinutes)}</b> growth for today's tree.
          </p>
          <Button block size="lg" loading={busy} onClick={() => pick('none')}>
            Log session
          </Button>
        </>
      )}
    </Modal>
  );
}

function ChoiceCard({
  onClick, disabled, loading, golden, icon, title, body, growth, multiplier,
}: {
  onClick: () => void; disabled?: boolean; loading?: boolean; golden?: boolean;
  icon: React.ReactNode; title: string; body: string; growth: number; multiplier: string;
}) {
  return (
    <motion.button
      whileTap={disabled ? undefined : { y: 3 }}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'group relative text-left border-[3px] border-ink p-4 flex flex-col gap-2 shadow-hard transition-colors disabled:opacity-60 disabled:cursor-not-allowed',
        golden ? 'ff-grid text-paper' : 'bg-paper text-ink hover:bg-lime-light'
      )}
    >
      <div className="flex items-center justify-between">
        <span className={cx('w-10 h-10 border-[3px] border-ink inline-flex items-center justify-center', golden ? 'bg-lime text-ink' : 'bg-ink text-lime')}>
          {loading ? <Spinner size={18} /> : icon}
        </span>
        <span className={cx('ff-chip', golden ? 'bg-lime' : '')}>{multiplier}</span>
      </div>
      <div className={cx('text-[26px] mt-1 leading-none', golden && '[text-shadow:2px_2px_0_#0D0D14]')}>{title}</div>
      <div className={cx('text-[14px] leading-snug', golden ? 'text-paper' : 'text-ink-muted')}>{body}</div>
      <div className={cx('text-[18px] mt-auto pt-1', golden ? 'text-lime' : 'text-cobalt')}>+{growth} growth</div>
    </motion.button>
  );
}
