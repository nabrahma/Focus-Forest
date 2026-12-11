import { Button, Modal } from '../ui';
import PixelTree from '../pixel/PixelTree';
import { useSessionStore } from '../../stores/sessionStore';

/** Shown when a Deep Focus session was abandoned by leaving the tab. */
export default function WitheredModal() {
  const witheredAt = useSessionStore(s => s.witheredAt);
  const set = useSessionStore(s => s.set);
  const close = () => set({ witheredAt: null });

  return (
    <Modal open={witheredAt !== null} onClose={close} width={440} icon="wilt" eyebrow="Deep Focus" title="Your tree wilted">
      <div className="flex flex-col items-center text-center">
        <div className="ff-grid border-[3px] border-ink w-full flex justify-center pt-2"><PixelTree stage={3} withered scale={3} animated={false} /></div>
        <p className="text-[16px] text-ink-soft mt-4 max-w-sm">
          You left FocusForest for more than 10 seconds during Deep Focus, so this session didn’t count. Today’s tree keeps
          everything it already earned.
        </p>
        <Button className="mt-6" block size="lg" onClick={close}>
          Plant another
        </Button>
        <p className="text-[13px] text-ink-muted mt-3">Deep Focus can be turned off in timer settings.</p>
      </div>
    </Modal>
  );
}
