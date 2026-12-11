import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, KeyRound, Plus } from 'lucide-react';
import { useGroupLeaderboard, useGroups, useSoloLeaderboard } from '../hooks/useForestData';
import { Avatar, Button, EmptyState, Segmented, Skeleton, cx } from '../components/ui';
import { PageContainer, PageHeader } from '../components/layout/Brand';
import PixelIcon from '../components/pixel/PixelIcon';
import PixelTree from '../components/pixel/PixelTree';
import { CreateGroupModal, JoinGroupModal } from '../components/groups/GroupModals';
import type { LeaderboardEntry, LeaderboardScope } from '../types';

/**
 * Ranks — the competitive layer. Friends (everyone in your squads), Global, and
 * Squads: small teams of up to 5 that grow a forest together.
 */
type Tab = 'friends' | 'global' | 'squads';

export default function RanksPage() {
  const [params, setParams] = useSearchParams();
  const tab = (['friends', 'global', 'squads'].includes(params.get('tab') ?? '') ? params.get('tab') : 'friends') as Tab;

  return (
    <PageContainer narrow>
      <PageHeader
        title="Ranks"
        subtitle={tab === 'squads' ? 'Grow a forest with up to 4 friends and climb the squad board.' : 'Ranked by full trees grown — one possible per day.'}
        right={
          <Segmented
            layoutId="ranks-tab"
            value={tab}
            onChange={v => setParams(v === 'friends' ? {} : { tab: v }, { replace: true })}
            options={[
              { value: 'friends', label: 'Friends' },
              { value: 'global', label: 'Global' },
              { value: 'squads', label: 'Squads' },
            ]}
          />
        }
      />
      {tab === 'squads' ? <Squads /> : <Leaderboard key={tab} scope={tab} />}
    </PageContainer>
  );
}

// ── Solo leaderboard ─────────────────────────────────────────────────────────
function Leaderboard({ scope }: { scope: LeaderboardScope }) {
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useSoloLeaderboard(scope);
  const entries = data?.pages.flatMap(p => p.entries) ?? [];
  const me = entries.find(e => e.isCurrentUser);

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-[170px]" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );
  }

  if (entries.length <= 1 && scope === 'friends') {
    return (
      <EmptyState
        className="ff-card"
        art={<PixelTree stage={2} scale={2} />}
        title="No friends on the board yet"
        body="Your friends are everyone in your squads. Start one and share the code — then race to grow the bigger forest."
        action={
          <Link to="/ranks?tab=squads" className="ff-btn ff-btn-primary ff-btn-md">
            Go to squads
          </Link>
        }
      />
    );
  }

  const top = entries.slice(0, 3);
  const rest = entries.slice(3);

  return (
    <div>
      <Podium top={top} />
      <ol className="mt-5 space-y-2">
        {rest.map(e => (
          <Row key={e.userId} e={e} />
        ))}
      </ol>
      {hasNextPage && (
        <div className="flex justify-center mt-5">
          <Button variant="secondary" size="sm" loading={isFetchingNextPage} onClick={() => fetchNextPage()}>
            Show more
          </Button>
        </div>
      )}
      {!me && data?.pages[0] && (
        <p className="font-mono text-[12px] text-fog-dim text-center mt-6">
          You’re not on this page yet{scope === 'global' ? ' — or your profile is private' : ''}. Grow full trees to climb.
        </p>
      )}
    </div>
  );
}

const PODIUM = [
  { place: 2, tone: 'bg-night-700 border-night-500', label: 'text-fog', h: 'h-16' },
  { place: 1, tone: 'bg-gold border-night-900 text-night-900', label: 'text-night-900', h: 'h-24' },
  { place: 3, tone: 'bg-night-700 border-night-500', label: 'text-fog', h: 'h-12' },
];

function Podium({ top }: { top: LeaderboardEntry[] }) {
  const byPlace = (p: number) => top[p - 1];
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-4 items-end">
      {PODIUM.map(({ place, tone, label, h }) => {
        const e = byPlace(place);
        if (!e) return <div key={place} />;
        return (
          <div key={place} className="flex flex-col items-center text-center min-w-0">
            <PixelTree stage={4} glow={place === 1 ? 4 : 0} scale={place === 1 ? 2 : 1} animated={place === 1} />
            <Avatar name={e.name} url={e.avatarUrl} size={place === 1 ? 44 : 36} ring={e.isCurrentUser} />
            <div className="font-pixel text-[15px] sm:text-[17px] mt-2 truncate max-w-full">{e.isCurrentUser ? 'You' : e.name}</div>
            <div className="font-mono text-[11px] text-fog-muted">{e.totalTrees} trees</div>
            <div className={cx('w-full mt-2 rounded-t-px border-2 border-b-0 flex items-start justify-center pt-2', tone, h)}>
              <span className={cx('ff-num text-[20px]', label)}>{place}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Row({ e }: { e: LeaderboardEntry }) {
  return (
    <li
      className={cx(
        'flex items-center gap-3 rounded-px border-2 px-3 py-2.5',
        e.isCurrentUser ? 'border-mint bg-mint/10' : 'border-night-700 bg-night-800'
      )}
    >
      <span className="ff-num text-[13px] w-9 text-fog-muted text-right">{e.rank}</span>
      <Avatar name={e.name} url={e.avatarUrl} size={34} />
      <span className="flex-1 min-w-0 truncate text-[15px] font-medium">
        {e.name}
        {e.isCurrentUser && <span className="text-mint"> (you)</span>}
      </span>
      <span className={cx('inline-flex items-center gap-1 font-mono text-[12px] w-12 justify-end', e.currentStreak ? 'text-ember' : 'text-fog-dim')}>
        <PixelIcon name="flame" scale={1} /> {e.currentStreak}
      </span>
      <span className="ff-num text-[15px] w-12 text-right">{e.totalTrees}</span>
    </li>
  );
}

// ── Squads ───────────────────────────────────────────────────────────────────
function Squads() {
  const navigate = useNavigate();
  const { data: groups, isLoading } = useGroups();
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);

  return (
    <div>
      <div className="flex gap-3">
        <Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>
          Start a squad
        </Button>
        <Button variant="secondary" icon={<KeyRound size={16} />} onClick={() => setJoining(true)}>
          Join with code
        </Button>
      </div>

      <div className="mt-5 space-y-2">
        {isLoading ? (
          <Skeleton className="h-20" />
        ) : !groups?.length ? (
          <EmptyState
            className="ff-card-flat"
            art={<PixelTree stage={1} scale={2} />}
            title="You’re not in a squad yet"
            body="A squad is up to 5 people growing a forest side by side. See who’s focusing right now, and race on the squad board."
          />
        ) : (
          groups.map(g => (
            <Link
              key={g.id}
              to={`/ranks/squads/${g.id}`}
              className="flex items-center gap-4 rounded-px border-2 border-night-700 bg-night-800 px-4 py-3.5 hover:border-mint transition-colors"
            >
              <span className="w-11 h-11 shrink-0 rounded-px bg-mint text-night-900 border-2 border-night-900 inline-flex items-center justify-center font-pixel font-bold text-[18px]">
                {g.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-pixel text-[19px] truncate">{g.name}</span>
                <span className="block font-mono text-[11px] text-fog-muted mt-0.5">
                  {g.memberCount}/5 members · {g.activeMemberCount ?? 0} grew today{g.isAdmin ? ' · admin' : ''}
                </span>
              </span>
              <ChevronRight size={18} className="text-fog-dim" />
            </Link>
          ))
        )}
      </div>

      <SquadBoard />

      <CreateGroupModal open={creating} onClose={() => setCreating(false)} onCreated={() => undefined} />
      <JoinGroupModal open={joining} onClose={() => setJoining(false)} onJoined={id => navigate(`/ranks/squads/${id}`)} />
    </div>
  );
}

function SquadBoard() {
  const { data, isLoading } = useGroupLeaderboard('global');
  const entries = data?.pages.flatMap(p => p.entries).slice(0, 10) ?? [];
  if (isLoading || entries.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="ff-h2 mb-3">Squad board</h2>
      <ol className="space-y-2">
        {entries.map(e => (
          <li
            key={e.groupId}
            className={cx('flex items-center gap-3 rounded-px border-2 px-3 py-2.5', e.isMember ? 'border-mint bg-mint/10' : 'border-night-700 bg-night-800')}
          >
            <span className={cx('ff-num text-[13px] w-9 text-right', e.rank === 1 ? 'text-gold' : 'text-fog-muted')}>{e.rank}</span>
            <span className="flex-1 min-w-0 truncate text-[15px] font-medium">
              {e.name}
              {e.isMember && <span className="text-mint"> (yours)</span>}
            </span>
            <span className="font-mono text-[12px] text-fog-dim">{e.memberCount}/5</span>
            <span className="ff-num text-[15px] w-14 text-right">{e.totalTrees}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
