import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, KeyRound, Plus } from 'lucide-react';
import { useGroupLeaderboard, useGroups, useIslandBoard, useLeague, useSoloLeaderboard } from '../hooks/useForestData';
import { Avatar, Button, EmptyState, PosterHead, Segmented, Skeleton, cx } from '../components/ui';
import { PageContainer } from '../components/layout/Brand';
import PixelIcon from '../components/pixel/PixelIcon';
import PixelTree from '../components/pixel/PixelTree';
import { CreateGroupModal, JoinGroupModal } from '../components/groups/GroupModals';
import type { LeaderboardEntry, LeaderboardScope } from '../types';
import Sprite from '../components/pixel/Sprite';
import { drawNavIcon } from '../world/icons';
import { isGuest } from '../lib/guest';
import { Bunting } from '../components/pixel/Decor';

/**
 * Ranks — the competitive layer. Friends (everyone in your squads), Global, and
 * Squads: small teams of up to 5 that grow a forest together.
 */
type Tab = 'league' | 'friends' | 'global' | 'islands' | 'squads';

export default function RanksPage() {
  const [params, setParams] = useSearchParams();
  const tab = (['league', 'friends', 'global', 'islands', 'squads'].includes(params.get('tab') ?? '') ? params.get('tab') : 'league') as Tab;

  return (
    <PageContainer narrow>
      <PosterHead
        title="Ranks"
        icon={tab === 'squads' ? 'squad' : tab === 'islands' ? 'forest' : 'ranks'}
        className="mb-4"
        band={tab === 'league' ? 'days you show up + this week = your league' : tab === 'squads' ? 'you + 4 friends = one forest' : tab === 'islands' ? 'likes + island score = best island' : 'full trees + streaks = your rank'}
      />
      <div className="flex justify-between items-center gap-3 mb-6">
        <span className="font-mono text-[11px] text-ink-muted hidden sm:block">
          {tab === 'league' ? 'A fresh race every Monday, against keepers at your level.' : tab === 'squads' ? 'Squads of up to 5 grow side by side.' : tab === 'islands' ? 'Most liked this week, then highest score. Tap to visit.' : 'Ranked by full trees grown, one possible per day.'}
        </span>
          <Segmented
            layoutId="ranks-tab"
            value={tab}
            onChange={v => setParams(v === 'league' ? {} : { tab: v }, { replace: true })}
            options={[
              { value: 'league', label: 'League' },
              { value: 'friends', label: 'Friends' },
              { value: 'global', label: 'Global' },
              { value: 'islands', label: 'Islands' },
              { value: 'squads', label: 'Squads' },
            ]}
          />
      </div>
      {isGuest() ? <GuestBoards /> : tab === 'league' ? <LeagueBoard /> : tab === 'squads' ? <Squads /> : tab === 'islands' ? <IslandBoard /> : <Leaderboard key={tab} scope={tab} />}
    </PageContainer>
  );
}

/**
 * This week's league: a fresh race every Monday against about 25 keepers at
 * your level. Points are stages grown this week, at most 4 a day, so showing
 * up on more days beats one long day. The top places move up a league.
 */
function LeagueBoard() {
  const { data, isLoading } = useLeague();
  if (isLoading || !data) return <Skeleton className="h-[320px]" />;
  const n = data.entries.length;
  const days = Math.max(0, Math.ceil((Date.parse(data.endsAt) - Date.now()) / 86400000));
  return (
    <div className="ff-panel p-4 sm:p-5">
      <div className="flex items-end justify-between gap-3 mb-3">
        <div>
          <div className="ff-label text-cobalt">This week’s league</div>
          <div className="font-dot text-[30px] leading-none mt-1">{data.league}</div>
        </div>
        <div className="text-right font-mono text-[12px] text-ink-muted">
          {days <= 1 ? 'Ends tonight' : `${days} days left`}
          <br />
          points = stages grown, 4 a day at most
        </div>
      </div>
      <ol className="space-y-1.5">
        {data.entries.map(e => {
          const up = data.promote && e.rank <= data.promote;
          const down = data.relegate && e.rank > n - data.relegate && n > data.promote + data.relegate;
          return (
            <li
              key={e.userId}
              className={cx(
                'flex items-center gap-3 border-2 px-3 py-1.5',
                e.isCurrentUser ? 'bg-lime border-ink shadow-hard-sm' : 'bg-paper border-ink/30',
                !!up && !e.isCurrentUser && 'border-l-[6px] border-l-lime-deep',
                !!down && !e.isCurrentUser && 'border-l-[6px] border-l-paper-4'
              )}
            >
              <span className="ff-num text-[18px] w-7 text-right text-cobalt">{e.rank}</span>
              <Avatar name={e.name} url={e.avatarUrl} size={28} />
              <span className="flex-1 min-w-0 truncate text-[15px]">{e.isCurrentUser ? 'You' : e.name}</span>
              {up ? <span className="font-mono text-[11px] text-lime-ink">▲ up</span> : down ? <span className="font-mono text-[11px] text-ink-muted">▼ down</span> : null}
              <span className="ff-num text-[18px] w-8 text-right">{e.points}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** A guest's island lives in this browser only, so the boards wait for an account. */
function GuestBoards() {
  return (
    <div className="ff-panel p-6 text-center">
      <p className="text-[20px]">The boards are for saved islands</p>
      <p className="text-[15px] text-ink-soft mt-2 max-w-md mx-auto">
        Your island lives in this browser for now. Save it to an account to rank with friends, join a squad and let other keepers visit.
      </p>
      <Link to="/signup" className="ff-btn ff-btn-primary ff-btn-md mt-5 inline-flex">
        Save your island
      </Link>
    </div>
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
        className="ff-panel"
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
        <p className="font-mono text-[12px] text-ink-muted text-center mt-6">
          You’re not on this page yet{scope === 'global' ? ' — or your profile is private' : ''}. Grow full trees to climb.
        </p>
      )}
    </div>
  );
}

const PODIUM = [
  { place: 2, tone: 'bg-lime', label: 'text-ink', h: 'h-16' },
  { place: 1, tone: 'ff-grid', label: 'text-paper [text-shadow:3px_3px_0_#0D0D14]', h: 'h-24' },
  { place: 3, tone: 'bg-paper-3', label: 'text-ink', h: 'h-12' },
];

function Podium({ top }: { top: LeaderboardEntry[] }) {
  const byPlace = (p: number) => top[p - 1];
  return (
    <div className="ff-panel relative px-3 sm:px-6 pt-16 grid grid-cols-3 gap-2 sm:gap-5 items-end ff-stipple">
      <Bunting />
      {PODIUM.map(({ place, tone, label, h }) => {
        const e = byPlace(place);
        if (!e) return <div key={place} />;
        return (
          <div key={place} className="flex flex-col items-center text-center min-w-0">
            <PixelTree stage={4} glow={place === 1 ? 4 : place === 2 ? 3 : 0} species={place === 2 ? 'pine' : 'oak'} scale={place === 1 ? 2 : 1} animated={place === 1} />
            <Avatar name={e.name} url={e.avatarUrl} size={place === 1 ? 44 : 36} ring={e.isCurrentUser} />
            <div className="text-[16px] sm:text-[19px] mt-2 truncate max-w-full">{e.isCurrentUser ? 'You' : e.name}</div>
            <div className="font-mono text-[11px] text-ink-muted">{e.totalTrees} full trees</div>
            <div className={cx('w-full mt-2 border-[3px] border-b-0 border-ink flex items-start justify-center pt-2', tone, h)}>
              <span className={cx('ff-num text-[30px]', label)}>{place}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Row({ e }: { e: LeaderboardEntry }) {
  return (
    <li>
      <Link
        to={`/island/${e.userId}`}
        title={`Visit ${e.isCurrentUser ? 'your' : `${e.name}’s`} island`}
        className={cx(
          'flex items-center gap-3 border-[3px] border-ink px-3 py-2 transition-transform hover:-translate-y-px',
          e.isCurrentUser ? 'bg-lime shadow-hard-sm' : 'bg-paper hover:bg-white'
        )}
      >
      <span className="ff-num text-[20px] w-9 text-cobalt text-right">{e.rank}</span>
      <Avatar name={e.name} url={e.avatarUrl} size={34} />
      <span className="flex-1 min-w-0 truncate text-[17px]">
        {e.name}
        {e.isCurrentUser && <span className="text-cobalt"> (you)</span>}
      </span>
      <span className={cx('inline-flex items-center gap-1 font-mono text-[12px] font-bold w-12 justify-end', e.currentStreak ? 'text-cobalt' : 'text-ink-muted')}>
        <PixelIcon name="flame" scale={1} /> {e.currentStreak}
      </span>
      <span className="ff-num text-[20px] w-12 text-right">{e.totalTrees}</span>
      </Link>
    </li>
  );
}

// ── Best islands ─────────────────────────────────────────────────────────────
function IslandBoard() {
  const { data, isLoading } = useIslandBoard();
  if (isLoading || !data) return <Skeleton className="h-72" />;
  return (
    <ol className="space-y-2">
      {data.map(e => (
        <li key={e.userId}>
          <Link
            to={`/island/${e.userId}`}
            className={cx(
              'flex items-center gap-3 border-[3px] border-ink px-3 py-2.5 transition-transform hover:-translate-y-px',
              e.isCurrentUser ? 'bg-lime shadow-hard-sm' : e.rank <= 3 ? 'bg-white shadow-hard-sm' : 'bg-paper hover:bg-white'
            )}
          >
            <span className="ff-num text-[22px] w-9 text-cobalt text-right">{e.rank}</span>
            <Avatar name={e.name} url={e.avatarUrl} size={36} ring={e.isCurrentUser} />
            <span className="flex-1 min-w-0">
              <span className="block truncate text-[17px]">
                {e.isCurrentUser ? 'Your island' : `${e.name}’s island`}
              </span>
              <span className="block font-mono text-[11px] text-ink-muted">score {e.score}</span>
            </span>
            <span className="inline-flex items-center gap-1 ff-num text-[20px] text-cobalt">
              <span className="text-[16px]">♥</span>
              {e.likesThisWeek}
            </span>
            <ChevronRight size={18} className="text-ink-muted" />
          </Link>
        </li>
      ))}
    </ol>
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
            className="ff-panel-dashed"
            art={<PixelTree stage={1} scale={2} />}
            title="You’re not in a squad yet"
            body="A squad is up to 5 people growing a forest side by side. See who’s focusing right now, and race on the squad board."
          />
        ) : (
          groups.map(g => (
            <Link
              key={g.id}
              to={`/ranks/squads/${g.id}`}
              className="flex items-center gap-4 border-[3px] border-ink bg-paper px-4 py-3 shadow-hard hover:-translate-x-px hover:-translate-y-px hover:bg-lime-light transition-transform"
            >
              <span className="w-12 h-12 shrink-0 ff-grid text-paper border-[3px] border-ink inline-flex items-center justify-center text-[24px] [text-shadow:2px_2px_0_#0D0D14]">
                {g.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[21px] truncate leading-tight">{g.name}</span>
                <span className="block font-mono text-[11px] text-ink-muted mt-1">
                  {g.memberCount}/5 members · {g.activeMemberCount ?? 0} grew today{g.isAdmin ? ' · admin' : ''}
                </span>
              </span>
              <ChevronRight size={20} />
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
      <div className="flex items-center gap-2.5 mb-3"><Sprite buf={drawNavIcon('squad')} scale={2} /><h2 className="ff-h2">Squad board</h2></div>
      <ol className="space-y-2">
        {entries.map(e => (
          <li
            key={e.groupId}
            className={cx('flex items-center gap-3 border-[3px] border-ink px-3 py-2', e.isMember ? 'bg-lime shadow-hard-sm' : 'bg-paper')}
          >
            <span className="ff-num text-[20px] w-9 text-right text-cobalt">{e.rank}</span>
            <span className="flex-1 min-w-0 truncate text-[17px]">
              {e.name}
              {e.isMember && <span className="text-cobalt"> (yours)</span>}
            </span>
            <span className="font-mono text-[12px] text-ink-muted">{e.memberCount}/5</span>
            <span className="ff-num text-[20px] w-14 text-right">{e.totalTrees}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
