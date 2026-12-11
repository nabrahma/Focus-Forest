import { Button, Modal } from '../ui';
import PixelTree from '../pixel/PixelTree';
import { useSessionStore } from '../../stores/sessionStore';

/** Shown when a Deep Focus session was abandoned by leaving the tab. */
export default function WitheredModal() {
  const witheredAt = useSessionStore(s => s.witheredAt);
  const set = useSessionStore(s => s.set);
  const close = () => set({ witheredAt: null });

  return (
    <Modal open={witheredAt !== null} onClose={close} width={420} eyebrow="Deep Focus">
      <div className="flex flex-col items-center text-center">
        <PixelTree stage={3} withered scale={3} animated={false} />
        <h2 className="ff-h2 text-[26px] mt-2">Your tree withered</h2>
        <p className="text-[14px] text-fog-muted mt-2 max-w-xs">
          You left FocusForest for more than 10 seconds during Deep Focus, so this session didn’t count. Today’s tree keeps
          everything it already earned.
        </p>
        <Button className="mt-6" block size="lg" onClick={close}>
          Plant another
        </Button>
        <p className="text-[12px] text-fog-dim mt-3">Deep Focus can be turned off in timer settings.</p>
      </div>
    </Modal>
  );
}
