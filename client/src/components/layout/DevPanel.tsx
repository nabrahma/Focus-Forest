import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FastForward, LogOut, RotateCcw, Wrench, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useSessionStore } from '../../stores/sessionStore';
import { useAuthStore } from '../../stores/authStore';
import { queryClient } from '../../lib/queryClient';
import { TitleBar } from '../retro';

/**
 * Floating dev-mode console: skip the running timer, reset the mock data, or
 * leave dev mode. Only mounted while dev mode is on.
 */
export default function DevPanel() {
  const [open, setOpen] = useState(false);
  const phase = useSessionStore(s => s.phase);
  const exitDevMode = useAuthStore(s => s.exitDevMode);
  const timing = phase === 'focus' || phase === 'break' || phase === 'longBreak';

  const finishTimer = () => {
    useSessionStore.getState().set({ deadline: Date.now() + 200 });
    toast('Timer skipped to the end', { icon: '⏩' });
  };

  const reset = async () => {
    const { resetDevDb } = await import('../../dev/mockBackend');
    resetDevDb();
    useSessionStore.getState().resetLoop();
    useSessionStore.getState().set({ carryForwardTask: null, lastResult: null });
    await queryClient.invalidateQueries();
    toast.success('Dev data reset');
  };

  return (
    <div className="relative">
      <button onClick={() => setOpen(o => !o)} className="ff-chip bg-orange !h-7 !px-2 hover:brightness-95" aria-expanded={open} aria-label="Dev mode tools">
        <Wrench size={12} /> DEV
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            className="absolute right-0 top-[calc(100%+12px)] z-50 ff-window w-[250px]"
          >
            <TitleBar
              title="Developer tools"
              onClose={() => setOpen(false)}
              actions={
                <button onClick={() => setOpen(false)} className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-orange-soft" aria-label="Close dev panel">
                  <X size={15} />
                </button>
              }
            />
            <div className="p-3 space-y-2">
              <p className="text-[11px] leading-snug text-ink/65">Dev mode: data is mocked and saved in this browser only.</p>
              <button onClick={finishTimer} disabled={!timing} className="ff-btn ff-btn-primary ff-btn-sm w-full !justify-start">
                <FastForward size={14} /> Finish timer now
              </button>
              <button onClick={reset} className="ff-btn ff-btn-secondary ff-btn-sm w-full !justify-start">
                <RotateCcw size={14} /> Reset demo data
              </button>
              <button onClick={exitDevMode} className="ff-btn ff-btn-danger ff-btn-sm w-full !justify-start">
                <LogOut size={14} /> Exit dev mode
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
