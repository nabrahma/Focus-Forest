import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Crown, Flame, KeyRound, Link2, LogOut, Plus, Trash2, UserMinus, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../stores/authStore';
import { useGroupCalendar, useGroupDetails, useGroupMemberStatus, useGroupStats, useGroups } from '../hooks/useForestData';
import { groupApi } from '../api';
import { Avatar, Button, Chip, Skeleton, StatTile, cx } from '../components/ui';
import { PageContainer } from '../components/layout/Brand';
import { IconPeople, Landscape, Window } from '../components/retro';
import Tree from '../components/forest/Tree';
import WeekForest from '../components/forest/WeekForest';
import { ConfirmModal, CreateGroupModal, InviteCode, JoinGroupModal, inviteLink, useCopy } from '../components/groups/GroupModals';
import { groupDays, emptyDay, weekComplete } from '../components/calendar/model';
import { formatMinutes, isoWeekId, mondayOf, todayStr, weekDates } from '../lib/forest';
import type { Group } from '../types';

const MAX_MEMBERS = 5;

export default function GroupsPage() {
  const [params, setParams] = useSearchParams();
  const { data: groups, isLoading } = useGroups();
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);

  const selectedId = params.get('g') ?? groups?.[0]?.id ?? null;
  const select = (id: string) => setParams({ g: id }, { replace: true });

  return (
    <PageContainer fit>
      {isLoading ? (
        <div className="grid lg:grid-cols-[300px_1fr] gap-5 lg:h-full">
          <Skeleton className="h-[260px] lg:h-full" />
          <Skeleton className="h-[420px] lg:h-full" />
        </div>
      ) : !groups || groups.length === 0 ? (
        <NoGroups onCreate={() => setCreateOpen(true)} onJoin={() => setJoinOpen(true)} />
      ) : (
        <div className="grid gap-4 lg:gap-5 lg:h-full lg:grid-cols-[290px_minmax(0,1fr)]">
          <GroupList groups={groups} selectedId={selectedId} onSelect={select} onCreate={() => setCreateOpen(true)} onJoin={() => setJoinOpen(true)} />
          <AnimatePresence mode="wait">
            {selectedId && (
              <motion.div key={selectedId} className="lg:min-h-0 flex" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.22 }}>
                <GroupDetail groupId={selectedId} summary={groups.find(g => g.id === selectedId)} onGone={() => setParams({}, { replace: true })} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <CreateGroupModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={g => select(g.id)} />
      <JoinGroupModal open={joinOpen} onClose={() => setJoinOpen(false)} onJoined={select} />
    </PageContainer>
  );
}

// ── Empty ─────────────────────────────────────────────────────────────────────
function NoGroups({ onCreate, onJoin }: { onCreate: () => void; onJoin: () => void }) {
  return (
    <div className="lg:h-full flex items-center justify-center">
      <Window title="Groups" className="w-full max-w-[860px]" bodyClassName="grid md:grid-cols-2 rounded-b-[11px] overflow-hidden">
        <Landscape className="h-[260px] md:h-auto md:min-h-[340px] border-b-[2.5px] md:border-b-0 md:border-r-[2.5px] border-ink">
          <div className="absolute inset-x-0 bottom-3 flex justify-center items-end -space-x-12">
            <Tree stage={3} glow={1} size={150} swayDelay={-0.4} />
            <Tree stage={4} glow={4} size={190} interactive />
            <Tree stage={2} size={130} swayDelay={-1} />
          </div>
        </Landscape>
        <div className="p-6 flex flex-col justify-center">
          <IconPeople size={52} />
          <h2 className="ff-display font-bold text-[24px] leading-tight mt-3">Grow a forest together</h2>
          <p className="text-[13px] text-ink/65 mt-2.5">
            Groups hold up to five friends. Every session anyone completes grows the group forest — and the calendar shows exactly who showed up.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 mt-6">
            <Button icon={<Plus size={16} />} onClick={onCreate}>
              Create a group
            </Button>
            <Button variant="secondary" icon={<KeyRound size={16} />} onClick={onJoin}>
              Join with a code
            </Button>
          </div>
        </div>
      </Window>
    </div>
  );
}

// ── List ──────────────────────────────────────────────────────────────────────
function GroupList({ groups, selectedId, onSelect, onCreate, onJoin }: { groups: Group[]; selectedId: string | null; onSelect: (id: string) => void; onCreate: () => void; onJoin: () => void }) {
  return (
    <Window title="Your groups" className="lg:min-h-0" bodyClassName="flex flex-col min-h-0">
      <div className="flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-x-visible lg:ff-scroll p-3 lg:flex-1 lg:min-h-0">
        {groups.map(g => {
          const active = g.id === selectedId;
          return (
            <motion.button
              key={g.id}
              whileTap={{ scale: 0.98 }}
              onClick={() => onSelect(g.id)}
              className={cx(
                'shrink-0 w-[220px] lg:w-full text-left border-[2.5px] border-ink rounded-box p-3 flex flex-col gap-2 transition-colors',
                active ? 'bg-teal' : 'bg-panel hover:bg-teal-soft'
              )}
              style={{ boxShadow: active ? 'var(--shadow-neo)' : 'var(--shadow-neo-sm)' }}
              aria-pressed={active}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="ff-display font-bold text-[15px] leading-tight">{g.name}</span>
                <span className="ff-chip !h-6 !text-[10px] shrink-0 bg-cream">{g.activeMemberCount ?? 0} active</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-ink/65">
                <span>
                  {g.memberCount}/{MAX_MEMBERS} members
                </span>
                {g.isAdmin && (
                  <span className="inline-flex items-center gap-1 font-bold">
                    <Crown size={12} /> Admin
                  </span>
                )}
              </div>
            </motion.button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-2.5 p-3 border-t-[2.5px] border-ink shrink-0">
        <Button size="sm" icon={<Plus size={14} />} onClick={onCreate}>
          Create
        </Button>
        <Button size="sm" variant="secondary" icon={<KeyRound size={14} />} onClick={onJoin}>
          Join
        </Button>
      </div>
    </Window>
  );
}

// ── Detail ────────────────────────────────────────────────────────────────────
function GroupDetail({ groupId, summary, onGone }: { groupId: string; summary?: Group; onGone: () => void }) {
  const me = useAuthStore(s => s.user);
  const qc = useQueryClient();
  const { data: group, isLoading } = useGroupDetails(groupId);
  const { data: stats } = useGroupStats(groupId);
  const { data: status } = useGroupMemberStatus(groupId);
  const { data: calendar } = useGroupCalendar(groupId);
  const { copied, copy } = useCopy();
  const [confirm, setConfirm] = useState<null | { kind: 'leave' | 'delete' | 'remove'; userId?: string; name?: string }>(null);

  const isAdmin = !!me && group?.adminUserId === me.id;
  const full = (group?.memberCount ?? 0) >= MAX_MEMBERS;

  const today = todayStr();
  const monday = mondayOf(today);
  const week = useMemo(() => {
    const map = groupDays(calendar, me?.id);
    return weekDates(monday).map(d => map.get(d) ?? emptyDay(d));
  }, [calendar, me?.id, monday]);

  const act = useMutation({
    mutationFn: async () => {
      if (!confirm) return;
      if (confirm.kind === 'delete') await groupApi.delete(groupId);
      else await groupApi.removeMember(groupId, confirm.kind === 'leave' ? me!.id : confirm.userId!);
    },
    onSuccess: () => {
      const kind = confirm?.kind;
      setConfirm(null);
      qc.invalidateQueries({ queryKey: ['groups'] });
      qc.invalidateQueries({ queryKey: ['group', groupId] });
      qc.invalidateQueries({ queryKey: ['leaderboard'] });
      if (kind === 'leave' || kind === 'delete') {
        toast.success(kind === 'leave' ? 'You left the group.' : 'Group deleted.');
        onGone();
      } else toast.success('Member removed.');
    },
    onError: () => toast.error('That didn’t work. Try again.'),
  });

  if (isLoading || !group) {
    return <Skeleton className="w-full h-[420px] lg:h-full" />;
  }

  const statusById = new Map((status ?? []).map(m => [m.userId, m]));
  const inFocus = (status ?? []).filter(m => m.status === 'focus_session').length;

  return (
    <Window
      title={group.name}
      className="w-full lg:min-h-0"
      bodyClassName="ff-scroll"
      actions={
        <Link to={`/calendar?group=${groupId}`} className="h-7 px-2 inline-flex items-center gap-1 rounded-md ff-display text-[11px] font-bold hover:bg-teal-soft">
          Calendar <ArrowUpRight size={12} />
        </Link>
      }
    >
      <div className="p-4 sm:p-5 space-y-5">
        {/* Header + invite */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {isAdmin && (
                <Chip tone="gold">
                  <Crown size={12} /> Admin
                </Chip>
              )}
              {inFocus > 0 && (
                <Chip tone="mint">
                  <span className="w-2 h-2 rounded-full bg-leaf ff-pulse-dot" /> {inFocus} focusing now
                </Chip>
              )}
            </div>
            <h2 className="ff-display font-bold text-[24px] md:text-[28px] leading-tight mt-2 break-words">{group.name}</h2>
            <div className="flex items-center gap-1.5 mt-3" aria-label={`${group.memberCount} of ${MAX_MEMBERS} members`}>
              {Array.from({ length: MAX_MEMBERS }, (_, i) => {
                const m = group.members[i];
                return m ? (
                  <Avatar key={m.userId} name={m.name} url={m.avatarUrl} size={34} ring={m.userId === me?.id} />
                ) : (
                  <span key={i} className="w-[34px] h-[34px] rounded-full border-[2.5px] border-dashed border-ink/35 inline-flex items-center justify-center text-ink/35">
                    <Plus size={13} />
                  </span>
                );
              })}
              <span className="ff-label ml-1.5">
                {group.memberCount}/{MAX_MEMBERS}
              </span>
            </div>
          </div>

          <div className="md:text-right shrink-0">
            <div className="ff-label">{full ? 'Group is full' : 'Invite code'}</div>
            <div className="flex md:justify-end">
              <InviteCode code={group.inviteCode} disabled={full} />
            </div>
            {full ? (
              <p className="text-[12px] text-ink/60 mt-2">5 of 5 — the invite link is disabled.</p>
            ) : (
              <button onClick={() => copy(inviteLink(group.inviteCode), 'Invite link copied')} className="ff-link inline-flex items-center gap-1.5 mt-3">
                <Link2 size={13} /> {copied === inviteLink(group.inviteCode) ? 'Copied!' : 'Copy invite link'}
              </button>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          <StatTile compact label="Group forest" value={group.forestStats.totalCompletedTrees} hint="Full trees" accent="sage" />
          <StatTile compact label="Focus minutes" value={stats?.totalMinutes ?? 0} hint={formatMinutes(stats?.totalMinutes ?? 0)} accent="teal" />
          <StatTile compact label="Sessions" value={stats?.sessions ?? 0} accent="peach" />
          <StatTile compact label="Growing today" value={stats?.todayTreeCount ?? summary?.activeMemberCount ?? 0} suffix={`/${group.memberCount}`} accent="gold" />
        </div>

        <div className="grid xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4">
          {/* This week's group forest */}
          <div className="rounded-box border-[2.5px] border-ink overflow-hidden flex flex-col">
            <div className="flex items-center justify-between gap-2 px-3 h-9 border-b-[2.5px] border-ink bg-cream">
              <span className="ff-display text-[12px] font-bold">This week’s forest</span>
              {weekComplete(week) ? (
                <Chip tone="green" className="!h-6">No bare days</Chip>
              ) : (
                <Link to={`/calendar?group=${groupId}&week=${isoWeekId(today)}`} className="ff-display text-[11px] font-bold underline underline-offset-2">
                  Open ↗
                </Link>
              )}
            </div>
            <Landscape clouds={false} className="h-[300px]">
              <div className="absolute inset-x-2 bottom-2 top-3">
                <WeekForest days={week} today={today} mode="group" layout="grid" />
              </div>
            </Landscape>
          </div>

          {/* Members */}
          <div className="rounded-box border-[2.5px] border-ink overflow-hidden bg-panel">
            <div className="flex items-center justify-between px-3 h-9 border-b-[2.5px] border-ink bg-cream">
              <span className="ff-display text-[12px] font-bold">Members</span>
              <Users size={14} />
            </div>
            <ul>
              {group.members.map(m => {
                const st = statusById.get(m.userId);
                const focusing = st?.status === 'focus_session';
                const self = m.userId === me?.id;
                return (
                  <li
                    key={m.userId}
                    className="flex items-center gap-2.5 px-3 py-2.5 border-b-2 border-dashed border-ink/15 last:border-0"
                  >
                    <div className="relative">
                      <Avatar name={m.name} url={m.avatarUrl} size={34} ring={self} />
                      <span
                        className={cx('absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-ink', focusing ? 'bg-leaf ff-pulse-dot' : 'bg-cream')}
                        title={focusing ? 'In a focus session' : 'Away'}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[13px] truncate">
                        {m.name} {self && <span className="text-ink/45 font-normal">(you)</span>}
                        {group.adminUserId === m.userId && <Crown size={11} className="inline ml-1 -mt-0.5" />}
                      </div>
                      <div className="text-[12px] text-ink/60 flex items-center gap-1.5">
                        {focusing ? 'Focusing' : 'Away'} · <Flame size={10} fill="#EE7B4E" /> {m.currentStreak}d · {formatMinutes(st?.contribution ?? 0)}
                      </div>
                    </div>
                    {isAdmin && !self && (
                      <button onClick={() => setConfirm({ kind: 'remove', userId: m.userId, name: m.name })} className="w-8 h-8 inline-flex items-center justify-center rounded-md border-2 border-transparent hover:border-ink hover:bg-orange-soft transition-colors" aria-label={`Remove ${m.name}`}>
                        <UserMinus size={15} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Danger zone */}
        <div className="flex flex-wrap justify-end gap-3">
          {!isAdmin && (
            <Button variant="secondary" size="sm" icon={<LogOut size={14} />} onClick={() => setConfirm({ kind: 'leave' })}>
              Leave group
            </Button>
          )}
          {isAdmin && (
            <Button variant="secondary" size="sm" icon={<Trash2 size={14} />} onClick={() => setConfirm({ kind: 'delete' })}>
              Delete group
            </Button>
          )}
        </div>
      </div>

      <ConfirmModal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        danger
        loading={act.isPending}
        onConfirm={() => act.mutate()}
        title={confirm?.kind === 'delete' ? 'Delete this group?' : confirm?.kind === 'leave' ? 'Leave this group?' : `Remove ${confirm?.name}?`}
        confirmLabel={confirm?.kind === 'delete' ? 'Delete group' : confirm?.kind === 'leave' ? 'Leave' : 'Remove'}
        body={
          confirm?.kind === 'delete'
            ? 'Everyone is removed and the group forest disappears from the leaderboard. Personal trees are not affected.'
            : confirm?.kind === 'leave'
            ? 'Your trees stop counting toward this group’s forest. You can rejoin with the invite code while there’s room.'
            : 'They can rejoin with the invite code while there’s room. Their personal forest is not affected.'
        }
      />
    </Window>
  );
}
