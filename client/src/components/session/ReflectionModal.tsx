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
          <div className="relative border-[2.5px] border-ink rounded-box bg-teal-soft px-4 py-3.5 mb-5">
            <div className="ff-label mb-1">Your task</div>
            <p className="ff-display text-[17px] font-bold leading-snug break-words">“{taskText}”</p>
          </div>
          <p className="text-[14px] font-semibold mb-3">Did you finish what you planned?</p>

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
          <p className="text-[12px] text-ink/60 mt-4 text-center">Carrying forward still grows your tree — no punishment for imperfection.</p>
        </>
      ) : (
        <>
          <p className="text-[14px] text-ink/70 mb-5">
            {focusMinutes} focused minutes, worth <b className="text-ink">+{growthPreview(focusMinutes)}</b> growth for today's tree.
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
      whileHover={disabled ? undefined : { x: -2, y: -2 }}
      whileTap={disabled ? undefined : { x: 3, y: 3 }}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'group relative text-left border-[2.5px] border-ink rounded-box p-4 flex flex-col gap-2 transition-shadow disabled:opacity-60 disabled:cursor-not-allowed',
        golden ? 'bg-mustard-soft' : 'bg-panel'
      )}
      style={{ boxShadow: 'var(--shadow-neo)' }}
    >
      <div className="flex items-center justify-between">
        <span className={cx('w-10 h-10 rounded-lg border-[2.5px] border-ink inline-flex items-center justify-center', golden ? 'bg-mustard' : 'bg-teal')}>
          {loading ? <Spinner size={18} /> : icon}
        </span>
        <span className="ff-chip bg-cream">{multiplier}</span>
      </div>
      <div className="ff-display font-bold text-[18px] mt-1">{title}</div>
      <div className="text-[12px] text-ink/65 leading-snug">{body}</div>
      <div className={cx('ff-display font-bold text-[14px] mt-auto pt-1', golden ? 'text-[#A56F12]' : 'text-leaf')}>+{growth} growth</div>
    </motion.button>
  );
}
