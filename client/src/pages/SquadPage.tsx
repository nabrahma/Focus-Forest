import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Check, Link2, X } from 'lucide-react';
import { groupApi } from '../api';
import { useAuthStore } from '../stores/authStore';
import { useGroupCalendar, useGroupDetails, useGroupMemberStatus, useGroupStats } from '../hooks/useForestData';
import { formatMinutes, mondayOf, todayStr, weekDates, weekdayShort } from '../lib/forest';
import { Avatar, Band, Button, Chip, Meter, Skeleton, Stat, cx } from '../components/ui';
import { PageContainer } from '../components/layout/Brand';
import PixelIcon from '../components/pixel/PixelIcon';
import PixelTree, { MiniTree } from '../components/pixel/PixelTree';
import { speciesOf } from '../world/world';
import { hashStr } from '../world/art';
import { ConfirmModal, InviteCode, inviteLink, useCopy } from '../components/groups/GroupModals';

const MAX_MEMBERS = 5;

/** One squad: who's focusing now, everyone's week of trees, and the numbers. */
/** Full trees each member adds toward the squad's weekly Heartwood. */
const SQUAD_TREES_EACH = 4;

export default function SquadPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const me = useAuthStore(s => s.user);
  const qc = useQueryClient();
  const { data: group, isLoading, isError } = useGroupDetails(id);
  const { data: stats } = useGroupStats(id);
  const { data: status } = useGroupMemberStatus(id);
  const { data: calendar } = useGroupCalendar(id);
  const { copied, copy } = useCopy();
  const [confirm, setConfirm] = useState<null | { kind: 'leave' | 'delete' | 'remove'; userId?: string; name?: string }>(null);

  const today = todayStr();
  const days = weekDates(mondayOf(today));
  // date → userId → tree
  const grid = useMemo(() => {
    const m = new Map<string, Map<string, { stage: number; glowLevel: number; totalSessions: number; species?: string | null }>>();
    for (const d of calendar ?? []) m.set(d.date, new Map(d.members.map(x => [x.userId, x])));
    return m;
  }, [calendar]);

  const act = useMutation({
    mutationFn: async () => {
      if (!confirm) return;
      if (confirm.kind === 'delete') await groupApi.delete(id);
      else await groupApi.removeMember(id, confirm.kind === 'leave' ? me!.id : confirm.userId!);
    },
    onSuccess: () => {
      const kind = confirm?.kind;
      setConfirm(null);
      qc.invalidateQueries({ queryKey: ['groups'] });
      qc.invalidateQueries({ queryKey: ['group', id] });
      qc.invalidateQueries({ queryKey: ['leaderboard'] });
      if (kind === 'leave' || kind === 'delete') {
        toast.success(kind === 'leave' ? 'You left the squad.' : 'Squad deleted.');
        navigate('/ranks?tab=squads', { replace: true });
      } else toast.success('Member removed.');
    },
    onError: () => toast.error(confirm?.kind === 'leave' ? 'Couldn’t leave the squad. Try again.' : confirm?.kind === 'delete' ? 'Couldn’t delete the squad. Try again.' : 'Couldn’t remove that member. Try again.'),
  });

  if (isError) {
    return (
      <PageContainer narrow>
        <BackLink />
        <p className="text-ink-muted mt-6">This squad doesn’t exist or you’re no longer in it.</p>
      </PageContainer>
    );
  }
  if (isLoading || !group) {
    return (
      <PageContainer narrow>
        <BackLink />
        <Skeleton className="h-10 w-60 mt-4" />
        <Skeleton className="h-[300px] mt-6" />
      </PageContainer>
    );
  }

  const isAdmin = !!me && group.adminUserId === me.id;
  const full = group.memberCount >= MAX_MEMBERS;
  const statusById = new Map((status ?? []).map(m => [m.userId, m]));
  const focusing = (status ?? []).filter(m => m.status === 'focus_session').length;
  // Rank members by this week's growth so the board reads like a race.
  const weekScore = (userId: string) => days.reduce((n, d) => n + (grid.get(d)?.get(userId)?.stage ?? 0), 0);
  const members = [...group.members].sort((a, b) => weekScore(b.userId) - weekScore(a.userId));

  return (
    <PageContainer narrow>
      <BackLink />

      <div className="ff-panel-flat mt-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5 px-4 sm:px-5 pt-4 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2 mb-3">
            {isAdmin && <Chip tone="cobalt"><PixelIcon name="crown" scale={1} /> Admin</Chip>}
            <Chip tone={focusing ? 'lime' : 'neutral'}>
              {focusing > 0 && <span className="w-2 h-2 bg-ink ff-blink" />}
              {focusing} focusing now
            </Chip>
          </div>
          <h1 className="ff-title wrap-break-word">{group.name}</h1>
          <p className="font-mono text-[12px] text-ink-muted mt-2">{group.memberCount}/{MAX_MEMBERS} members</p>
        </div>
        <div className="shrink-0">
          <div className="ff-label">{full ? 'Squad full' : 'Invite code'}</div>
          <InviteCode code={group.inviteCode} disabled={full} />
          {!full && (
            <button onClick={() => copy(inviteLink(group.inviteCode), 'Invite link copied')} className="ff-link inline-flex items-center gap-1.5 mt-2">
              {copied === inviteLink(group.inviteCode) ? <Check size={13} /> : <Link2 size={13} />} Copy invite link
            </button>
          )}
        </div>
      </div>
      <Band>{members.length} friends + 7 days = one Heartwood</Band>

      {/* The squad's shared goal: not who's ahead, what you grow together */}
      {(() => {
        const goal = members.length * SQUAD_TREES_EACH;
        const grown = days.reduce((n, date) => n + members.filter(m => (grid.get(date)?.get(m.userId)?.stage ?? 0) >= 4).length, 0);
        const pct = Math.min(1, grown / Math.max(1, goal));
        return (
          <section className="ff-panel mt-5 p-4 sm:p-5 flex items-center gap-4" aria-label="This week's squad goal">
            <PixelTree stage={pct >= 1 ? 4 : pct >= 0.66 ? 3 : pct >= 0.33 ? 2 : 1} glow={pct >= 1 ? 4 : 0} scale={1} animated={pct >= 1} />
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[18px]">{pct >= 1 ? 'Your Heartwood is in full bloom!' : 'This week’s shared Heartwood'}</span>
                <span className="ff-num text-[20px] text-cobalt tabular-nums">
                  {grown}/{goal}
                </span>
              </div>
              <Meter value={pct} segments={goal > 0 ? Math.min(20, goal) : 10} className="mt-2" label="Squad goal" />
              <p className="font-mono text-[12px] text-ink-muted mt-2">{SQUAD_TREES_EACH} full trees each this week grows it together. Everyone’s counts.</p>
            </div>
          </section>
        );
      })()}
      </div>

      {/* The board: members × this week */}
      <section className="ff-panel mt-6 overflow-x-auto ff-scroll">
        <table className="w-full min-w-[560px] border-collapse">
          <thead>
            <tr className="border-b-[3px] border-ink bg-paper-2">
              <th className="text-left ff-label font-normal px-4 py-3">This week</th>
              {days.map(d => (
                <th key={d} className={cx('ff-label py-3 w-14', d === today && 'bg-lime')}>
                  {weekdayShort(d).slice(0, 2)}
                </th>
              ))}
              <th className="ff-label font-normal text-right px-4 py-3">Focus</th>
            </tr>
          </thead>
          <tbody>
            {members.map(m => {
              const st = statusById.get(m.userId);
              const self = m.userId === me?.id;
              return (
                <tr key={m.userId} className={cx('border-b-2 border-ink last:border-0', self && 'bg-lime-light/60')}>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="relative">
                        <Avatar name={m.name} url={m.avatarUrl} size={34} ring={self} />
                        {st?.status === 'focus_session' && <span className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-lime border-2 border-ink ff-blink" title="Focusing now" />}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 text-[16px] truncate">
                          {self ? 'You' : m.name}
                          {group.adminUserId === m.userId && <PixelIcon name="crown" scale={1} className="text-cobalt shrink-0" />}
                        </span>
                        <span className={cx('inline-flex items-center gap-1 font-mono text-[11px] font-bold', m.currentStreak ? 'text-cobalt' : 'text-ink-muted')}>
                          <PixelIcon name="flame" scale={1} /> {m.currentStreak}
                        </span>
                      </span>
                      {isAdmin && !self && (
                        <button
                          onClick={() => setConfirm({ kind: 'remove', userId: m.userId, name: m.name })}
                          className="ml-auto w-7 h-7 inline-flex items-center justify-center border-2 border-transparent hover:border-ink hover:bg-paper-2"
                          aria-label={`Remove ${m.name}`}
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                  {days.map(d => {
                    const t = grid.get(d)?.get(m.userId);
                    const grown = !!t && t.totalSessions > 0;
                    return (
                      <td key={d} className={cx('text-center align-bottom h-[56px] py-1', d === today && 'bg-lime/30', d > today && 'opacity-40')}>
                        {grown ? <MiniTree stage={t!.stage} glow={t!.glowLevel} species={speciesOf({ date: d, species: t!.species }, hashStr(m.userId))} /> : <span className="inline-block w-2.5 h-2.5 bg-paper-3 border-2 border-paper-4 mb-2" />}
                      </td>
                    );
                  })}
                  <td className="px-4 text-right font-mono text-[12px] font-bold whitespace-nowrap">{formatMinutes(st?.contribution ?? 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {stats && (
        <div className="ff-panel grid grid-cols-2 sm:grid-cols-4 gap-5 mt-6 p-5">
          <Stat label="Grew today" value={stats.todayTreeCount} suffix={`/${group.memberCount}`} tone="cobalt" />
          <Stat label="Full trees" value={stats.treesCompleted} />
          <Stat label="Sessions" value={stats.sessions} />
          <Stat label="Hours" value={Math.round(stats.totalMinutes / 60)} />
        </div>
      )}

      <div className="flex flex-wrap gap-3 mt-8">
        <Button variant="secondary" size="sm" onClick={() => setConfirm({ kind: 'leave' })}>
          Leave squad
        </Button>
        {isAdmin && (
          <Button variant="danger" size="sm" onClick={() => setConfirm({ kind: 'delete' })}>
            Delete squad
          </Button>
        )}
      </div>

      <ConfirmModal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        loading={act.isPending}
        danger={confirm?.kind !== 'leave'}
        onConfirm={() => act.mutate()}
        title={confirm?.kind === 'delete' ? 'Delete this squad?' : confirm?.kind === 'leave' ? 'Leave this squad?' : `Remove ${confirm?.name}?`}
        confirmLabel={confirm?.kind === 'delete' ? 'Delete squad' : confirm?.kind === 'leave' ? 'Leave' : 'Remove'}
        body={
          confirm?.kind === 'delete'
            ? 'Everyone is removed and the squad board entry disappears. Personal forests are not affected.'
            : confirm?.kind === 'leave'
            ? isAdmin && group.memberCount > 1
              ? 'Admin passes to the longest-standing member. Your own forest stays with you.'
              : 'Your own forest stays with you. You can rejoin with the invite code while there is room.'
            : 'They can rejoin with the invite code while there is room.'
        }
      />
    </PageContainer>
  );
}

function BackLink() {
  return (
    <Link to="/ranks?tab=squads" className="inline-flex items-center gap-1.5 font-mono text-[12px] font-bold text-ink-muted hover:text-ink">
      <ArrowLeft size={14} /> Squads
    </Link>
  );
}
