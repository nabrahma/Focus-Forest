import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CloudSun, FastForward, LogOut, RotateCcw, Sprout, UserPlus, Wrench, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useSessionStore } from '../../stores/sessionStore';
import { useAuthStore } from '../../stores/authStore';
import { queryClient } from '../../lib/queryClient';
import { beginFocus } from '../../lib/sessionEngine';
import { resetStory } from '../../story/save';
import { stopWarp, warp } from '../../dev/timeWarp';
import { nextDevSky, useDevSky } from '../../dev/devSky';

/**
 * Floating dev-mode console: watch a tree grow in fast-forward, skip the
 * running timer, reset the demo (data and story), or leave dev mode. Only
 * mounted while dev mode is on.
 */
export default function DevPanel() {
  const [open, setOpen] = useState(false);
  const phase = useSessionStore(s => s.phase);
  const exitDevMode = useAuthStore(s => s.exitDevMode);
  const timing = phase === 'focus' || phase === 'break' || phase === 'longBreak';

  const navigate = useNavigate();
  const userId = useAuthStore(s => s.user?.id ?? 'guest');
  const idle = phase === 'idle';

  const finishTimer = () => {
    stopWarp();
    useSessionStore.getState().set({ deadline: Date.now() + 200 });
    toast('Timer skipped to the end', { icon: '⏩' });
  };

  /** Today's tree to a sapling, a 50-minute session, run ~90x fast: ~35 s to a full tree. */
  const watchGrow = async () => {
    setOpen(false);
    const { setDevTodaySapling } = await import('../../dev/mockBackend');
    setDevTodaySapling();
    await queryClient.invalidateQueries({ queryKey: ['trees'] });
    useSessionStore.getState().set({ variant: 'deep_work' });
    navigate('/');
    await beginFocus('Demo: sapling to full tree');
    warp(90);
  };

  const sky = useDevSky();

  const speedUp = () => {
    warp(90);
    toast('Timer running 90× fast', { icon: '⏩' });
  };

  /** Everything a first-time keeper sees: an empty island, the prologue, the first lesson. */
  const newPlayer = async () => {
    setOpen(false);
    stopWarp();
    const { startDevAsNewPlayer } = await import('../../dev/mockBackend');
    startDevAsNewPlayer();
    resetStory(userId);
    useSessionStore.getState().resetLoop();
    useSessionStore.getState().set({ carryForwardTask: null, lastResult: null, variant: 'classic' });
    await queryClient.resetQueries();
    navigate('/');
    toast.success('You’re a new keeper: day one, empty island');
  };

  const reset = async () => {
    setOpen(false);
    stopWarp();
    const { resetDevDb } = await import('../../dev/mockBackend');
    resetDevDb();
    resetStory(userId);
    useSessionStore.getState().resetLoop();
    useSessionStore.getState().set({ carryForwardTask: null, lastResult: null, variant: 'classic' });
    await queryClient.invalidateQueries();
    navigate('/');
    toast.success('Demo reset: story from the start, today’s tree a sapling');
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="inline-flex items-center gap-1.5 h-9 px-2.5 border-[3px] border-ink bg-cobalt text-paper font-mono text-[11px] font-bold hover:bg-cobalt-deep"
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
            className="absolute right-0 top-[calc(100%+10px)] z-50 ff-panel w-[260px]"
          >
            <div className="flex items-center justify-between px-3 pt-3">
              <span className="ff-label text-cobalt">Developer tools</span>
              <button onClick={() => setOpen(false)} className="w-7 h-7 inline-flex items-center justify-center text-ink-muted hover:bg-paper-2" aria-label="Close dev panel">
                <X size={15} />
              </button>
            </div>
            <div className="p-3 space-y-2">
              <p className="text-[12px] leading-snug text-ink-muted">Dev mode: data is mocked and saved in this browser only.</p>
              <button onClick={() => void watchGrow()} disabled={!idle} className="ff-btn ff-btn-primary ff-btn-sm w-full !justify-start !shadow-none">
                <Sprout size={14} /> Watch sapling → full tree
              </button>
              <button onClick={speedUp} disabled={phase !== 'focus'} className="ff-btn ff-btn-secondary ff-btn-sm w-full !justify-start !shadow-none">
                <FastForward size={14} /> Fast-forward timer (90×)
              </button>
              <button onClick={finishTimer} disabled={!timing} className="ff-btn ff-btn-secondary ff-btn-sm w-full !justify-start !shadow-none">
                <FastForward size={14} /> Finish timer now
              </button>
              <button onClick={() => void nextDevSky()} className="ff-btn ff-btn-secondary ff-btn-sm w-full !justify-start !shadow-none">
                <CloudSun size={14} /> {sky === null ? 'Preview sky: story start → end' : `Sky after chapter ${sky - 1} · next`}
              </button>
              <button onClick={() => void newPlayer()} disabled={!idle} className="ff-btn ff-btn-secondary ff-btn-sm w-full !justify-start !shadow-none">
                <UserPlus size={14} /> Start as a new player
              </button>
              <button onClick={reset} className="ff-btn ff-btn-secondary ff-btn-sm w-full !justify-start !shadow-none">
                <RotateCcw size={14} /> Reset demo (data + story)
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
