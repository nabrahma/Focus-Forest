import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useStatsSummary, useTreeCalendar } from '../hooks/useForestData';
import { useAuthStore } from '../stores/authStore';
import ForestField from '../components/forest/ForestField';
import { FallingLeaves } from '../components/forest/Ambient';
import { Landscape } from '../components/retro';
import { localDateOf, todayStr } from '../lib/forest';

/**
 * Zen view — nothing to do, just your forest in the wind with leaves drifting
 * past. Esc or "Exit view" returns to where you came from.
 */
export default function ZenModePage() {
  const navigate = useNavigate();
  const user = useAuthStore(s => s.user);
  const { data: stats } = useStatsSummary();
  const { data: trees } = useTreeCalendar();
  const sessions = stats?.sessions ?? 0;

  const exit = () => (window.history.length > 1 ? navigate(-1) : navigate('/dashboard'));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && exit();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="h-[100dvh] bg-paper md:p-2.5">
      <div className="relative h-full overflow-hidden md:rounded-[22px] md:border-[3px] md:border-ink">
        <Landscape accentTree className="absolute inset-0">
          <FallingLeaves count={18} />
          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4 sm:p-6 z-10">
            <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="ff-card px-4 py-3">
              <div className="ff-label">Zen view</div>
              <p className="ff-display font-bold text-[16px] sm:text-[20px]">
                {sessions > 0 ? `You did ${sessions.toLocaleString()} sessions` : 'Your forest starts with one session'}
              </p>
            </motion.div>
            <button onClick={exit} className="ff-btn ff-btn-secondary ff-btn-sm !h-10 shrink-0">
              <X size={16} /> Exit view
            </button>
          </div>
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-x-0 bottom-0 h-[72%]"
          >
            <ForestField trees={trees ?? []} today={todayStr()} since={user ? localDateOf(user.createdAt) : undefined} weeks={10} />
          </motion.div>
        </Landscape>
      </div>
    </div>
  );
}
