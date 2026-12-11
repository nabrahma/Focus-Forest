import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Check, Link2, X } from 'lucide-react';
import { groupApi } from '../api';
import { useAuthStore } from '../stores/authStore';
import { useGroupCalendar, useGroupDetails, useGroupMemberStatus, useGroupStats } from '../hooks/useForestData';
import { formatMinutes, mondayOf, todayStr, weekDates, weekdayShort } from '../lib/forest';
import { Avatar, Button, Chip, Skeleton, Stat, cx } from '../components/ui';
import { PageContainer } from '../components/layout/Brand';
import PixelIcon from '../components/pixel/PixelIcon';
import { ConfirmModal, InviteCode, inviteLink, useCopy } from '../components/groups/GroupModals';

const MAX_MEMBERS = 5;

/** One squad: who's focusing now, everyone's week of trees, and the numbers. */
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
    const m = new Map<string, Map<string, { stage: number; glowLevel: number; totalSessions: number }>>();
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
    onError: () => toast.error('That didn’t work. Try again.'),
  });

  if (isError) {
    return (
      <PageContainer narrow>
        <BackLink />
        <p className="text-fog-muted mt-6">This squad doesn’t exist or you’re no longer in it.</p>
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

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5 mt-4">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2 mb-3">
            {isAdmin && <Chip tone="gold"><PixelIcon name="crown" scale={1} /> Admin</Chip>}
            <Chip tone={focusing ? 'mint' : 'neutral'}>
              {focusing > 0 && <span className="w-2 h-2 bg-mint ff-pulse-dot" />}
              {focusing} focusing now
            </Chip>
          </div>
          <h1 className="ff-h1 break-words">{group.name}</h1>
          <p className="font-mono text-[12px] text-fog-muted mt-2">{group.memberCount}/{MAX_MEMBERS} members</p>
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

      {/* The board: members × this week */}
      <section className="ff-card mt-7 overflow-x-auto ff-scroll">
        <table className="w-full min-w-[560px] border-collapse">
          <thead>
            <tr className="border-b-2 border-night-700">
              <th className="text-left ff-label font-normal px-4 py-3">This week</th>
              {days.map(d => (
                <th key={d} className={cx('ff-label font-normal py-3 w-12', d === today && '!text-mint')}>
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
                <tr key={m.userId} className="border-b-2 border-night-700 last:border-0">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="relative">
                        <Avatar name={m.name} url={m.avatarUrl} size={34} ring={self} />
                        {st?.status === 'focus_session' && <span className="absolute -right-1 -bottom-1 w-3 h-3 bg-mint border-2 border-night-800 ff-pulse-dot" title="Focusing now" />}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 text-[14px] font-medium truncate">
                          {self ? 'You' : m.name}
                          {group.adminUserId === m.userId && <PixelIcon name="crown" scale={1} className="text-gold shrink-0" />}
                        </span>
                        <span className={cx('inline-flex items-center gap-1 font-mono text-[11px]', m.currentStreak ? 'text-ember' : 'text-fog-dim')}>
                          <PixelIcon name="flame" scale={1} /> {m.currentStreak}
                        </span>
                      </span>
                      {isAdmin && !self && (
                        <button
                          onClick={() => setConfirm({ kind: 'remove', userId: m.userId, name: m.name })}
                          className="ml-auto w-7 h-7 inline-flex items-center justify-center rounded-px text-fog-dim hover:text-rose hover:bg-night-700"
                          aria-label={`Remove ${m.name}`}
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                  {days.map(d => {
                    const t = grid.get(d)?.get(m.userId);
                    const src = t && t.totalSessions > 0 ? `/sprites/mini-${Math.max(1, Math.min(4, t.stage))}${t.glowLevel >= 3 ? '-gold' : ''}.png` : null;
                    return (
                      <td key={d} className={cx('text-center py-1', d === today && 'bg-mint/5', d > today && 'ff-hatch')}>
                        {src ? <img src={src} alt="" width={32} height={32} className="pixel inline-block" /> : <span className="inline-block w-2 h-2 bg-night-600" />}
                      </td>
                    );
                  })}
                  <td className="px-4 text-right font-mono text-[12px] text-fog-muted whitespace-nowrap">{formatMinutes(st?.contribution ?? 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 mt-7">
          <Stat label="Grew today" value={stats.todayTreeCount} suffix={`/${group.memberCount}`} tone="mint" />
          <Stat label="Full trees" value={stats.treesCompleted} />
          <Stat label="Sessions" value={stats.sessions} />
          <Stat label="Hours" value={Math.round(stats.totalMinutes / 60)} />
        </div>
      )}

      <div className="flex flex-wrap gap-3 mt-10 pt-6 border-t-2 border-night-700">
        <Button variant="secondary" size="sm" onClick={() => setConfirm({ kind: 'leave' })}>
          Leave squad
        </Button>
        {isAdmin && (
          <Button variant="ghost" size="sm" className="!text-rose" onClick={() => setConfirm({ kind: 'delete' })}>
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
    <Link to="/ranks?tab=squads" className="inline-flex items-center gap-1.5 font-mono text-[12px] text-fog-muted hover:text-fog">
      <ArrowLeft size={14} /> Squads
    </Link>
  );
}
