import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, CornerDownRight } from 'lucide-react';
import { Button, Modal, Spinner, cx } from '../ui';
import { useSessionStore } from '../../stores/sessionStore';
import { submitSession } from '../../lib/sessionEngine';
import { growthPreview, variantLabel } from '../../lib/forest';

/**
 * The honest-reflection popup (PRD 2 / 3.3): did you actually finish what you
 * planned? "Done" is worth 1.5× and gives the tree its golden glow; "Carry
 * forward" is worth 1.0× and moves the task into the next session.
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
    <Modal open={open} dismissible={false} width={560} eyebrow={`${variantLabel(variant)} · ${focusMinutes} min`} title="Session complete!">
      {taskText ? (
        <>
          <div className="relative border-2 border-night-600 rounded-px bg-night-900 px-4 py-3.5 mb-5">
            <div className="ff-label mb-2">Your task</div>
            <p className="font-pixel text-[20px] leading-snug break-words">{taskText}</p>
          </div>
          <p className="text-[15px] font-medium mb-3">Did you finish what you planned?</p>

          <div className="grid sm:grid-cols-2 gap-3">
            <ChoiceCard
              onClick={() => pick('completed')}
              disabled={busy}
              loading={busy && choice === 'completed'}
              golden
              icon={<Check size={22} strokeWidth={3} />}
              title="Done"
              body="Task complete. Your tree gets a golden glow."
              growth={growthPreview(focusMinutes, 'completed')}
              multiplier="1.5×"
            />
            <ChoiceCard
              onClick={() => pick('carried')}
              disabled={busy}
              loading={busy && choice === 'carried'}
              icon={<CornerDownRight size={22} strokeWidth={3} />}
              title="Carry forward"
              body="Not yet. It moves into your next session."
              growth={growthPreview(focusMinutes, 'carried')}
              multiplier="1.0×"
            />
          </div>
          <p className="text-[12px] text-fog-muted mt-4 text-center">Carrying forward still grows your tree — no punishment for imperfection.</p>
        </>
      ) : (
        <>
          <p className="text-[15px] text-fog-muted mb-5">
            {focusMinutes} focused minutes, worth <b className="text-mint">+{growthPreview(focusMinutes)}</b> growth for today's tree.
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
        'group relative text-left border-[3px] rounded-px p-4 flex flex-col gap-2 transition-colors disabled:opacity-60 disabled:cursor-not-allowed',
        golden ? 'bg-gold text-night-900 border-night-900 shadow-gold hover:bg-gold-soft' : 'bg-night-700 text-fog border-night-500 shadow-px hover:bg-night-600'
      )}
    >
      <div className="flex items-center justify-between">
        <span className={cx('w-10 h-10 rounded-px border-2 inline-flex items-center justify-center', golden ? 'border-night-900 bg-night-900 text-gold' : 'border-night-500 bg-night-900 text-mint')}>
          {loading ? <Spinner size={18} /> : icon}
        </span>
        <span className={cx('ff-chip', golden ? 'border-night-900 text-night-900' : 'border-night-500 text-fog-muted')}>{multiplier}</span>
      </div>
      <div className="font-pixel font-semibold text-[22px] mt-1">{title}</div>
      <div className={cx('text-[13px] leading-snug', golden ? 'text-night-900/75' : 'text-fog-muted')}>{body}</div>
      <div className={cx('font-pixel font-semibold text-[16px] mt-auto pt-1', golden ? 'text-night-900' : 'text-mint')}>+{growth} growth</div>
    </motion.button>
  );
}
