import { useState } from 'react';
import toast from 'react-hot-toast';
import { Share2 } from 'lucide-react';
import { Button, Modal, Skeleton } from '../ui';
import DayCard, { shareCard, type CardDay } from '../pixel/DayCard';
import { useSessions } from '../../hooks/useForestData';
import { useAuthStore } from '../../stores/authStore';
import { longDate, parseDateStr, timeOf, variantLabel } from '../../lib/forest';

/** Day number since the user's first day — the card's collector number. */
export function useDayNumber() {
  const createdAt = useAuthStore(s => s.user?.createdAt);
  return (date: string) => {
    if (!createdAt) return 1;
    const start = new Date(createdAt);
    start.setHours(0, 0, 0, 0);
    return Math.max(1, Math.round((parseDateStr(date).getTime() - start.getTime()) / 86_400_000) + 1);
  };
}

/** A day opened from the forest: its collectible card, what grew it, and share. */
export default function DayModal({ day, onClose }: { day: CardDay | null; onClose: () => void }) {
  const dayNumber = useDayNumber();
  const owner = useAuthStore(s => s.user?.name);
  const { data, isLoading } = useSessions({ startDate: day?.date, endDate: day?.date, limit: 50 }, !!day);
  const [sharing, setSharing] = useState(false);

  const sessions = (data?.sessions ?? []).filter(s => s.state !== 'active');
  const completed = sessions.filter(s => s.state !== 'abandoned');
  const minutes = completed.reduce((n, s) => n + s.focusMinutes, 0);
  const grown = !!day && day.totalSessions > 0;

  const share = async () => {
    if (!day) return;
    setSharing(true);
    try {
      const how = await shareCard(day, dayNumber(day.date), minutes || undefined, owner);
      if (how === 'downloaded') toast.success('Card saved as an image');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') toast.error('Could not create the card image.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <Modal open={!!day} onClose={onClose} width={420} eyebrow={day ? longDate(day.date) : ''}>
      {day && (
        <div className="flex flex-col items-center">
          <DayCard day={day} number={dayNumber(day.date)} minutes={isLoading ? undefined : minutes} scale={3} />

          {grown && (
            <Button className="mt-5" block variant="secondary" icon={<Share2 size={16} />} loading={sharing} onClick={share}>
              Share card
            </Button>
          )}

          <div className="w-full mt-6">
            <div className="ff-label mb-3">{grown ? 'What grew it' : 'Nothing planted this day'}</div>
            {isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-11" />
                <Skeleton className="h-11" />
              </div>
            ) : sessions.length === 0 ? (
              <p className="text-[13px] text-fog-muted">{grown ? 'Session details are not available for this day.' : 'Bare soil stays bare — the forest never lies.'}</p>
            ) : (
              <ul className="space-y-1.5">
                {sessions.map(s => (
                  <li key={s.id} className="flex items-center gap-3 rounded-px bg-night-900 border-2 border-night-700 px-3 py-2">
                    <span className="font-mono text-[11px] text-fog-dim w-14 shrink-0">{timeOf(s.createdAt)}</span>
                    <span className="flex-1 min-w-0 text-[13px] truncate">{s.taskText || variantLabel(s.variant)}</span>
                    <span className="font-mono text-[11px] text-fog-muted shrink-0">{s.focusMinutes}m</span>
                    <span
                      className={
                        s.state === 'abandoned'
                          ? 'ff-chip border-rose/40 text-rose'
                          : s.taskStatus === 'completed'
                          ? 'ff-chip border-gold/40 text-gold'
                          : 'ff-chip border-mint/40 text-mint'
                      }
                    >
                      {s.state === 'abandoned' ? 'Withered' : s.taskStatus === 'completed' ? 'Golden' : `+${s.stageProgress}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
