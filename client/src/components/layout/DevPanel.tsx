import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FastForward, LogOut, RotateCcw, Wrench, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useSessionStore } from '../../stores/sessionStore';
import { useAuthStore } from '../../stores/authStore';
import { queryClient } from '../../lib/queryClient';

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
      <button
        onClick={() => setOpen(o => !o)}
        className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-px border-2 border-ember/60 bg-ember/10 text-ember font-mono text-[11px] font-bold hover:bg-ember/20"
        aria-expanded={open}
        aria-label="Dev mode tools"
      >
        <Wrench size={13} /> DEV
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="absolute right-0 top-[calc(100%+10px)] z-50 ff-card !border-night-500 shadow-px w-[260px]"
          >
            <div className="flex items-center justify-between px-3 pt-3">
              <span className="ff-label text-ember">Developer tools</span>
              <button onClick={() => setOpen(false)} className="w-7 h-7 inline-flex items-center justify-center rounded-px text-fog-muted hover:bg-night-700" aria-label="Close dev panel">
                <X size={15} />
              </button>
            </div>
            <div className="p-3 space-y-2">
              <p className="text-[12px] leading-snug text-fog-muted">Dev mode: data is mocked and saved in this browser only.</p>
              <button onClick={finishTimer} disabled={!timing} className="ff-btn ff-btn-primary ff-btn-sm w-full !justify-start !shadow-none">
                <FastForward size={14} /> Finish timer now
              </button>
              <button onClick={reset} className="ff-btn ff-btn-secondary ff-btn-sm w-full !justify-start !shadow-none">
                <RotateCcw size={14} /> Reset demo data
              </button>
              <button onClick={exitDevMode} className="ff-btn ff-btn-danger ff-btn-sm w-full !justify-start !shadow-none">
                <LogOut size={14} /> Exit dev mode
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
