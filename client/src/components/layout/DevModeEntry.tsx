import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Terminal } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../stores/authStore';
import { DEV_MODE_AVAILABLE } from '../../dev/devMode';
import { Spinner } from '../ui';

/**
 * "Enter dev mode" — skips login and runs the whole app against the in-browser
 * mock API with demo data. Only rendered where dev mode is available.
 */
export default function DevModeEntry() {
  const enterDevMode = useAuthStore(s => s.enterDevMode);
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);

  if (!DEV_MODE_AVAILABLE) return null;

  const go = async () => {
    setBusy(true);
    try {
      await enterDevMode();
      toast.success('Dev mode — demo data, no login');
      navigate((location.state as { from?: string } | null)?.from ?? '/dashboard', { replace: true });
    } catch {
      toast.error('Could not start dev mode.');
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={go}
      disabled={busy}
      className="group w-full mt-4 flex items-center gap-3 rounded-box border-[2.5px] border-dashed border-ink/60 hover:border-ink bg-panel/70 hover:bg-mustard-soft px-3.5 py-2.5 text-left transition-colors disabled:opacity-60"
    >
      <span className="w-9 h-9 shrink-0 rounded-lg border-[2.5px] border-ink bg-ink text-cream inline-flex items-center justify-center">
        {busy ? <Spinner size={15} /> : <Terminal size={16} />}
      </span>
      <span className="min-w-0">
        <span className="block ff-display font-bold text-[13px]">Enter dev mode</span>
        <span className="block text-[12px] text-ink/60 leading-snug">Skip login and test everything with demo data.</span>
      </span>
      <span className="ml-auto ff-display font-bold text-[16px] transition-transform group-hover:translate-x-1" aria-hidden>
        ▸
      </span>
    </button>
  );
}
