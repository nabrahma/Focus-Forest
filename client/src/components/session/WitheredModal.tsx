import { Button, Modal } from '../ui';
import Tree from '../forest/Tree';
import { useSessionStore } from '../../stores/sessionStore';

/** Shown when a Deep Focus session was abandoned by leaving the tab. */
export default function WitheredModal() {
  const witheredAt = useSessionStore(s => s.witheredAt);
  const set = useSessionStore(s => s.set);
  const close = () => set({ witheredAt: null });

  return (
    <Modal open={witheredAt !== null} onClose={close} width={440} eyebrow="Deep Focus">
      <div className="flex flex-col items-center text-center">
        <Tree stage={2} withered size={180} animated={false} />
        <h2 className="ff-display text-[22px] font-bold mt-1">Your tree withered</h2>
        <p className="text-[13px] text-ink/60 mt-2 max-w-xs">
          You left FocusForest for more than 10 seconds during Deep Focus, so this session didn't count.
          Today's tree keeps everything it already earned.
        </p>
        <Button className="mt-6" block size="lg" onClick={close}>
          Plant another
        </Button>
        <p className="text-[11px] text-ink/50 mt-3">You can turn Deep Focus off in the timer settings.</p>
      </div>
    </Modal>
  );
}
