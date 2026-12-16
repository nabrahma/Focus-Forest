import { useState } from 'react';
import toast from 'react-hot-toast';
import { Share2 } from 'lucide-react';
import { Button, Modal, Skeleton, cx } from '../ui';
import DayCard, { shareCard, type CardDay } from '../pixel/DayCard';
import { useSessions } from '../../hooks/useForestData';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useAuthStore } from '../../stores/authStore';
import { longDate, parseDateStr, timeOf, todayStr, variantLabel } from '../../lib/forest';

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

/** A day opened from the island: its collectible card, what grew it, and share. */
export default function DayModal({ day, onClose }: { day: CardDay | null; onClose: () => void }) {
  const dayNumber = useDayNumber();
  const user = useAuthStore(s => s.user);
  const small = useIsMobile(420);
  const { data, isLoading } = useSessions({ startDate: day?.date, endDate: day?.date, limit: 50 }, !!day);
  const [sharing, setSharing] = useState(false);

  const sessions = (data?.sessions ?? []).filter(s => s.state !== 'active');
  const completed = sessions.filter(s => s.state !== 'abandoned');
  const minutes = completed.reduce((n, s) => n + s.focusMinutes, 0);
  const grown = !!day && day.totalSessions > 0;
  const isToday = day?.date === todayStr();

  const share = async () => {
    if (!day) return;
    setSharing(true);
    try {
      const how = await shareCard({ day, n: dayNumber(day.date), minutes: minutes || undefined, seed: user?.id ?? 'guest', today: isToday }, user?.name);
      if (how === 'downloaded') toast.success('Card saved as an image');
    } catch {
      toast.error('Could not create the card image.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <Modal open={!!day} onClose={onClose} icon="cal" width={720} eyebrow={day ? longDate(day.date) : ''} title={isToday ? 'Today' : `Day ${day ? dayNumber(day.date) : ''}`}>
      {day && (
        <div className="grid sm:grid-cols-[auto_minmax(0,1fr)] gap-6 items-start">
          <div className="flex flex-col items-center gap-4">
            <DayCard day={day} number={dayNumber(day.date)} minutes={isLoading ? undefined : minutes} scale={small ? Math.min(2, (window.innerWidth - 72) / 192) : 2} today={isToday} />
            {grown && (
              <Button block variant="cobalt" icon={<Share2 size={16} />} loading={sharing} onClick={share}>
                Share card
              </Button>
            )}
          </div>

          <div className="min-w-0">
            <div className="ff-label mb-3">{grown ? 'What grew it' : isToday ? 'Nothing planted yet' : 'Nothing planted this day'}</div>
            {isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-11" />
                <Skeleton className="h-11" />
              </div>
            ) : sessions.length === 0 ? (
              <p className="text-[15px] text-ink-muted">
                {grown ? 'Session details are not available for this day.' : isToday ? 'Start a session on the Focus tab and a seed goes in the ground.' : 'A rest day. The ground grew moss and wildflowers instead.'}
              </p>
            ) : (
              <ul className="border-[3px] border-ink divide-y-2 divide-ink bg-white/60">
                {sessions.map(s => (
                  <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="font-mono text-[11px] text-ink-muted w-14 shrink-0">{timeOf(s.createdAt)}</span>
                    <span className="flex-1 min-w-0 text-[15px] truncate">{s.taskText || variantLabel(s.variant)}</span>
                    <span className="font-mono text-[11px] shrink-0">{s.focusMinutes}m</span>
                    <span className={cx('ff-chip shrink-0', s.state === 'abandoned' ? 'bg-ink text-paper' : s.taskStatus === 'completed' ? 'bg-cobalt text-paper' : 'bg-lime')}>
                      {s.state === 'abandoned' ? 'Wilted' : s.taskStatus === 'completed' ? 'Bloom' : `+${s.stageProgress}`}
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
