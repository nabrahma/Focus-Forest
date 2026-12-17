import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft } from 'lucide-react';
import { islandApi } from '../api';
import { useVisitIsland } from '../hooks/useForestData';
import { todayStr } from '../lib/forest';
import { Avatar, Band, Skeleton, cx } from '../components/ui';
import WorldView from '../world/WorldView';
import { buildWorld } from '../world/world';
import { chaptersReached } from '../story/story';
import { useIsMobile } from '../hooks/useIsMobile';
import { Leaves } from '../components/island/BuildPanel';
import { Stamp, Tape } from '../components/pixel/Decor';

/**
 * Visiting someone's island: walk around it (read-only), see how it scores,
 * and leave a like for this week. Their trees, their layout, their species,
 * drawn by the same code as your own island.
 */
export default function VisitPage() {
  const { userId = '' } = useParams();
  const { data, isLoading, isError } = useVisitIsland(userId);
  const mobile = useIsMobile(1000);
  const qc = useQueryClient();
  const [liking, setLiking] = useState(false);

  const world = useMemo(() => {
    if (!data) return null;
    const days = data.trees.map(t => ({ date: t.date, stage: t.stage, glow: t.glowLevel, sessions: t.totalSessions, bare: t.isBare, species: t.species }));
    const last = days.reduce((m, d) => (d.date > m ? d.date : m), todayStr());
    const w = buildWorld(days, last, { grownDays: days.length, bestStreak: data.bestStreak }, data.owner.id, data.layout);
    // "today" is the owner's marker, not a visitor's
    for (const p of w.plots) p.today = false;
    // their sky as far as their story has likely got
    w.sky = chaptersReached({ grownDays: days.filter(d => d.sessions > 0).length, bestStreak: data.bestStreak });
    return w;
  }, [data]);

  const like = async () => {
    if (!data || data.isMe) return;
    setLiking(true);
    try {
      const res = await islandApi.like(data.owner.id, !data.likedByMe);
      qc.setQueryData(['island', 'visit', userId], { ...data, ...res });
      qc.invalidateQueries({ queryKey: ['island', 'board'] });
    } catch {
      toast.error('Couldn’t send that like.');
    } finally {
      setLiking(false);
    }
  };

  if (isError) {
    return (
      <div className="p-8 text-center">
        <p className="text-[18px]">That island isn’t open to visitors.</p>
        <Link to="/ranks?tab=islands" className="ff-link mt-3 inline-block">
          Back to the best islands
        </Link>
      </div>
    );
  }

  const avoid = mobile ? [{ x: 0, y: 0, w: 2000, h: 340 }] : [{ x: -520, y: -110, w: 520, h: 110 }];

  return (
    <div className="relative" style={{ minHeight: 'calc(100dvh - var(--ff-top) - var(--ff-bottom))' }}>
      <WorldView world={world} label={data ? `${data.owner.name}'s island` : 'An island'} className="absolute inset-0" avoid={avoid} insets={mobile ? { top: 330, bottom: 10 } : { top: 60, left: 430 }} />
      <div className={cx('absolute z-10 left-5', mobile ? 'top-4 right-5' : 'top-7 w-[390px]')}>
        {isLoading || !data ? (
          <Skeleton className="h-40" />
        ) : (
          <div className="ff-panel relative">
            <Tape />
            <div className="flex items-center gap-3 px-4 pt-4 pb-2.5 md:pt-5 md:pb-3">
              <Avatar name={data.owner.name} url={data.owner.avatarUrl} size={mobile ? 40 : 52} />
              <div className="min-w-0 flex-1">
                <div className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-cobalt">Visiting</div>
                <div className="text-[20px] md:text-[24px] leading-tight truncate">{data.isMe ? 'Your island' : `${data.owner.name}’s island`}</div>
              </div>
              <Stamp icon="forest" tone="cobalt" tilt={4} />
            </div>
            <Band>
              {data.trees.length} days grown + {data.layout.items.filter(i => i.at).length} decorations = {data.score.total} island score
            </Band>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 px-4 py-3 font-mono text-[11px]">
              {(
                [
                  ['Trees grown', data.score.trees],
                  ['Species variety', data.score.variety],
                  ['Decorations', data.score.decor],
                  ['Kinds of decor', data.score.kinds],
                ] as [string, number][]
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-ink/15 py-0.5">
                  <span className="text-ink-muted">{k}</span>
                  <span className="text-cobalt">+{v}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-3 px-4 pb-4">
              {data.isMe ? (
                <Link to="/forest" className="ff-key border-[3px] border-ink flex-1 justify-center">
                  Edit in Forest
                </Link>
              ) : (
                <button
                  onClick={like}
                  disabled={liking}
                  aria-pressed={data.likedByMe}
                  className={cx('ff-key border-[3px] border-ink flex-1 justify-center text-[18px]', data.likedByMe && 'bg-lime!')}
                >
                  <span className={cx('text-[20px]', data.likedByMe ? 'text-cobalt' : 'text-ink-muted')}>♥</span>
                  {data.likedByMe ? 'Liked' : 'Like this island'}
                </button>
              )}
              <div className="text-center">
                <div className="ff-num text-[22px] text-cobalt leading-none">{data.likesThisWeek}</div>
                <div className="font-mono text-[11px] text-ink-muted">this week</div>
              </div>
            </div>
          </div>
        )}
        <Link to="/ranks?tab=islands" className="ff-btn ff-btn-secondary ff-btn-sm mt-3 gap-1">
          <ArrowLeft size={14} /> Best islands
        </Link>
      </div>
      {!mobile && data && (
        <div className="absolute z-10 bottom-14 right-5 ff-widget px-3 py-2 shadow-hard text-[14px] pointer-events-none flex items-center gap-2">
          Islands are built with leaves from focused time: <Leaves n={data.score.decor} size="sm" /> spent here
        </div>
      )}
    </div>
  );
}
