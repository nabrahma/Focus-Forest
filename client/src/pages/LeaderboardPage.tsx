import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Flame, Globe, Trees, Users } from 'lucide-react';
import { useGroupLeaderboard, useSoloLeaderboard } from '../hooks/useForestData';
import { Avatar, Button, EmptyState, Segmented, Skeleton, cx } from '../components/ui';
import { PageContainer } from '../components/layout/Brand';
import { Landscape, Window } from '../components/retro';
import Tree from '../components/forest/Tree';
import type { LeaderboardScope } from '../types';

type Tab = 'solo' | 'groups';

interface Row {
  key: string;
  rank: number;
  name: string;
  avatarUrl?: string | null;
  trees: number;
  streak?: number;
  sub?: string;
  mine: boolean;
}

export default function LeaderboardPage() {
  const [tab, setTab] = useState<Tab>('solo');
  const [scope, setScope] = useState<LeaderboardScope>('global');

  const solo = useSoloLeaderboard(scope);
  const groups = useGroupLeaderboard(scope);
  const q = tab === 'solo' ? solo : groups;

  const rows: Row[] =
    tab === 'solo'
      ? (solo.data?.pages.flatMap(p => p.entries) ?? []).map(e => ({
          key: e.userId,
          rank: e.rank,
          name: e.name,
          avatarUrl: e.avatarUrl,
          trees: e.totalTrees,
          streak: e.currentStreak,
          mine: e.isCurrentUser,
        }))
      : (groups.data?.pages.flatMap(p => p.entries) ?? []).map(e => ({
          key: e.groupId,
          rank: e.rank,
          name: e.name,
          trees: e.totalTrees,
          sub: `${e.memberCount} member${e.memberCount === 1 ? '' : 's'}`,
          mine: e.isMember,
        }));

  const me = rows.find(r => r.mine);
  const empty = !q.isLoading && rows.length === 0;

  return (
    <PageContainer fit>
      <div className="flex flex-col gap-4 lg:h-full">
        <div className="flex flex-wrap gap-3 justify-between items-center">
          <Segmented
            layoutId="lb-tab"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'solo', label: <span className="inline-flex items-center gap-1.5"><Trees size={14} /> Solo</span> },
              { value: 'groups', label: <span className="inline-flex items-center gap-1.5"><Users size={14} /> Groups</span> },
            ]}
          />
          <Segmented
            layoutId="lb-scope"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'global', label: <span className="inline-flex items-center gap-1.5"><Globe size={14} /> Global</span> },
              { value: 'friends', label: <span className="inline-flex items-center gap-1.5"><Users size={14} /> Friends</span> },
            ]}
          />
        </div>

        <div className="grid gap-4 lg:gap-5 lg:flex-1 lg:min-h-0 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <Window title="Top three" className="lg:min-h-0" bodyClassName="rounded-b-[11px] overflow-hidden">
            <Landscape className="h-[330px] sm:h-[380px] lg:h-full">
              <AnimatePresence mode="wait">
                <motion.div key={`${tab}-${scope}`} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  {q.isLoading ? null : empty ? (
                    <div className="absolute inset-0 flex items-center justify-center p-4">
                      <div className="ff-card w-full max-w-sm">
                        <EmptyState
                          art={<Tree stage={1} size={110} />}
                          title={scope === 'friends' ? (tab === 'solo' ? 'No friends yet' : 'You’re not in any groups') : 'Nobody has grown a tree yet'}
                          body={scope === 'friends' ? 'Friends are the people in your groups. Create or join one to compare forests.' : 'Be the first — finish today’s tree and claim the top spot.'}
                          action={
                            <Link to={scope === 'friends' ? '/groups' : '/dashboard'}>
                              <Button>{scope === 'friends' ? 'Find a group' : 'Start growing'}</Button>
                            </Link>
                          }
                        />
                      </div>
                    </div>
                  ) : (
                    <Podium rows={rows.slice(0, 3)} groups={tab === 'groups'} />
                  )}
                </motion.div>
              </AnimatePresence>
            </Landscape>
          </Window>

          <Window
            title={tab === 'solo' ? 'Rankings' : 'Group rankings'}
            delay={0.06}
            className="lg:min-h-0 max-h-[620px] lg:max-h-none"
            bodyClassName="flex flex-col min-h-0"
            actions={<span className="ff-display text-[11px] font-bold">By full trees</span>}
          >
            <div className="flex-1 min-h-0 ff-scroll">
              {q.isLoading ? (
                <div className="p-4 space-y-2.5">
                  {[0, 1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-12" />)}
                </div>
              ) : (
                <ul>
                  {rows.map(r => (
                    <li
                      key={r.key}
                      className={cx('flex items-center gap-3 px-4 py-2.5 border-b-2 border-dashed border-ink/15 last:border-0', r.mine && 'bg-teal-soft')}
                    >
                      <span className={cx('w-9 h-7 shrink-0 rounded-md inline-flex items-center justify-center ff-display font-bold text-[12px] tabular-nums border-2', r.rank <= 3 ? 'border-ink bg-mustard-soft' : 'border-transparent text-ink/55')}>
                        #{r.rank}
                      </span>
                      {tab === 'solo' ? (
                        <Avatar name={r.name} url={r.avatarUrl} size={34} ring={r.mine} />
                      ) : (
                        <span className="w-[34px] h-[34px] rounded-lg border-[2.5px] border-ink bg-sage-soft inline-flex items-center justify-center shrink-0">
                          <Users size={15} />
                        </span>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-[13px] truncate">
                          {r.name} {r.mine && <span className="text-ink/50">{tab === 'solo' ? '(you)' : '(your group)'}</span>}
                        </div>
                        {r.sub && <div className="text-[12px] text-ink/60">{r.sub}</div>}
                      </div>
                      {r.streak !== undefined && (
                        <span className="inline-flex items-center gap-1 ff-display font-bold text-[13px] w-12 justify-end" title={`${r.streak}-day streak`}>
                          <Flame size={14} className={r.streak ? '' : 'text-ink/25'} fill={r.streak ? '#EE7B4E' : 'none'} />
                          {r.streak}
                        </span>
                      )}
                      <span className="ff-display font-bold text-[16px] w-16 text-right tabular-nums">
                        {r.trees}
                        <span className="text-[10px] ml-1 text-ink/50">trees</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {q.hasNextPage && (
                <div className="flex justify-center py-4">
                  <Button variant="secondary" size="sm" onClick={() => q.fetchNextPage()} loading={q.isFetchingNextPage}>
                    Load more
                  </Button>
                </div>
              )}
            </div>

            {me && (
              <div className="shrink-0 border-t-[2.5px] border-ink bg-teal px-4 py-2.5 flex items-center justify-between gap-3 rounded-b-[11px]">
                <span className="ff-display font-bold text-[13px]">{tab === 'solo' ? 'Your rank' : 'Your group'}</span>
                <span className="ff-display font-bold text-[16px]">
                  #{me.rank} · {me.trees} trees
                </span>
              </div>
            )}
          </Window>
        </div>
      </div>
    </PageContainer>
  );
}

// ── Podium ────────────────────────────────────────────────────────────────────
const PLACE = {
  1: { h: 26, tree: { stage: 4, glow: 4 }, bg: '#EAB43E', label: '1st', size: 1 },
  2: { h: 18, tree: { stage: 4, glow: 1 }, bg: '#A8D5D3', label: '2nd', size: 0.8 },
  3: { h: 12, tree: { stage: 3, glow: 0 }, bg: '#F4BFA2', label: '3rd', size: 0.72 },
} as const;

function Podium({ rows, groups }: { rows: Row[]; groups: boolean }) {
  // Visual order: 2nd, 1st, 3rd.
  const order = [rows[1], rows[0], rows[2]].filter(Boolean) as Row[];
  return (
    <div className="absolute inset-x-0 bottom-0 top-10 grid grid-cols-3 gap-3 sm:gap-6 items-end px-3 sm:px-10">
      {order.map(r => {
        const p = PLACE[r.rank as 1 | 2 | 3] ?? PLACE[3];
        const delay = r.rank === 1 ? 0.35 : r.rank === 2 ? 0.15 : 0.25;
        return (
          <div key={r.key} className="flex flex-col items-center h-full justify-end min-w-0">
            <motion.div
              className="flex flex-col items-center min-h-0"
              style={{ height: `${40 * p.size}%` }}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: delay + 0.3, type: 'spring', stiffness: 260, damping: 16 }}
            >
              <Tree stage={p.tree.stage} glow={p.tree.glow} size={200} tile={false} swayDelay={-r.rank} interactive className="h-full w-auto" />
            </motion.div>
            <div className="ff-card !shadow-neo-sm px-2 py-1.5 mb-2 text-center w-full max-w-[170px] min-w-0">
              <div className="flex items-center justify-center gap-1.5 min-w-0">
                {!groups && <Avatar name={r.name} url={r.avatarUrl} size={22} />}
                <span className="ff-display font-bold text-[11px] sm:text-[13px] truncate">{r.name}</span>
              </div>
              <div className="text-[10px] sm:text-[11px] text-ink/65 flex items-center justify-center gap-1.5">
                <b className="text-ink">{r.trees} trees</b>
                {r.streak !== undefined && (
                  <span className="inline-flex items-center gap-0.5">
                    <Flame size={11} fill="#EE7B4E" />
                    {r.streak}
                  </span>
                )}
              </div>
            </div>
            <motion.div
              initial={{ height: 0 }}
              animate={{ height: `${p.h}%` }}
              transition={{ delay, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="w-full border-[2.5px] border-b-0 border-ink rounded-t-box flex items-start justify-center pt-2 overflow-hidden"
              style={{ background: p.bg, maxHeight: 140, minHeight: 44 }}
            >
              <span className="ff-display font-bold text-[18px] sm:text-[22px]">{p.label}</span>
            </motion.div>
          </div>
        );
      })}
    </div>
  );
}
