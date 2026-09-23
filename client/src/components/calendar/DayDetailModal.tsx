import { CheckCircle2, CornerDownRight, Flame, Sparkles, XCircle } from 'lucide-react';
import Tree from '../forest/Tree';
import TreeGlyph from '../forest/TreeGlyph';
import { Avatar, Chip, Modal, Skeleton } from '../ui';
import { Landscape } from '../retro';
import { useSessions } from '../../hooks/useForestData';
import { GLOW_NAMES, STAGE_BLURBS, formatGrowth, longDate, stageName, timeOf, variantLabel } from '../../lib/forest';
import type { GroupCalendarDay } from '../../types';
import type { CalDay } from './model';

interface Props {
  day: CalDay | null;
  today: string;
  onClose: () => void;
  /** Group mode: the raw per-member breakdown for this date. */
  groupDay?: GroupCalendarDay | null;
  groupMode?: boolean;
  meId?: string;
}

/**
 * Tapping a calendar day (PRD 3.7): the day's tree plus every session —
 * variant, task and outcome. In group mode (PRD 3.8) it's the accountability
 * view instead: exactly which members showed up, their stage and streak.
 */
export default function DayDetailModal({ day, today, onClose, groupDay, groupMode, meId }: Props) {
  const open = !!day;
  const { data, isLoading } = useSessions({ startDate: day?.date, endDate: day?.date, limit: 50 }, open && !groupMode);
  const sessions = data?.sessions ?? [];
  const isToday = day?.date === today;

  if (groupMode) {
    const members = groupDay?.members ?? [];
    return (
      <Modal open={open} onClose={onClose} width={520} eyebrow="Group day" title={day ? longDate(day.date) : ''}>
        {members.length === 0 ? (
          <div className="flex flex-col items-center text-center py-4">
            <Tree stage={0} bare size={140} animated={false} />
            <p className="ff-display font-bold text-[16px] mt-2">Nobody studied this day.</p>
          </div>
        ) : (
          <>
            <p className="text-[13px] text-ink/60 mb-4">
              {members.length} member{members.length > 1 ? 's' : ''} showed up · {members.reduce((n, m) => n + m.totalSessions, 0)} sessions
            </p>
            <ul className="divide-y-2 divide-dashed divide-ink/15 border-[2.5px] border-ink rounded-box overflow-hidden">
              {members.map(m => (
                <li key={m.userId} className="flex items-center gap-3 px-4 py-3 bg-panel">
                  <Avatar name={m.name} url={m.avatarUrl} size={36} ring={m.userId === meId} />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-[14px] truncate">{m.userId === meId ? `${m.name} (you)` : m.name}</div>
                    <div className="text-[12px] text-ink/60">
                      {stageName(m.stage)} · {m.totalSessions} session{m.totalSessions === 1 ? '' : 's'}
                    </div>
                  </div>
                  <TreeGlyph day={{ stage: m.stage, glowLevel: m.glowLevel, totalSessions: m.totalSessions }} size={30} />
                  <span className="inline-flex items-center gap-1 ff-display font-bold text-[14px] w-12 justify-end">
                    <Flame size={14} fill="#EE7B4E" /> {m.currentStreak}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Modal>
    );
  }

  return (
    <Modal open={open} onClose={onClose} width={560} eyebrow={isToday ? 'Today' : 'Day details'} title={day ? longDate(day.date) : ''}>
      {day && (
        <>
          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="rounded-box border-[2.5px] border-ink overflow-hidden shrink-0">
              <Landscape clouds={false} golden={day.glowLevel >= 4} className="w-[190px] h-[170px]">
                <div className="absolute inset-x-0 bottom-0 flex justify-center">
                  <Tree stage={day.stage} glow={day.glowLevel} bare={day.isBare} empty={!day.isBare && day.totalSessions === 0 && !isToday} size={150} />
                </div>
              </Landscape>
            </div>
            <div className="flex-1 text-center sm:text-left">
              <div className="ff-display font-bold text-[20px]">
                {day.isBare ? 'Bare soil' : day.totalSessions === 0 ? (isToday ? 'Seed planted' : 'Nothing planted') : stageName(day.stage)}
              </div>
              <p className="text-[13px] text-ink/60 mt-1">
                {day.isBare
                  ? 'No sessions this day. The calendar keeps it honest.'
                  : day.totalSessions === 0
                  ? 'No sessions recorded.'
                  : STAGE_BLURBS[day.stage]}
              </p>
              <div className="flex flex-wrap justify-center sm:justify-start gap-2 mt-3">
                <Chip tone="neutral">{day.totalSessions} session{day.totalSessions === 1 ? '' : 's'}</Chip>
                {day.glowLevel > 0 && (
                  <Chip tone="gold">
                    <Sparkles size={12} /> {GLOW_NAMES[day.glowLevel]}
                  </Chip>
                )}
              </div>
            </div>
          </div>

          {day.totalSessions > 0 && (
            <div className="mt-6">
              <div className="ff-label mb-2">Sessions</div>
              {isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-14" />
                  <Skeleton className="h-14" />
                </div>
              ) : sessions.length === 0 ? (
                <p className="text-[12px] text-ink/55">Session details aren’t available for this day.</p>
              ) : (
                <ul className="border-[2.5px] border-ink rounded-box overflow-hidden divide-y-2 divide-dashed divide-ink/15">
                  {sessions.map(s => (
                    <li key={s.id} className="flex items-center gap-3 px-4 py-3 bg-panel">
                      <span className="ff-display font-bold text-[11px] w-16 shrink-0 text-ink/55">{timeOf(s.createdAt)}</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-[13px] font-semibold truncate">{s.taskText ?? 'No task'}</div>
                        <div className="text-[12px] text-ink/60">
                          {variantLabel(s.variant)} · {s.focusMinutes}m{s.state !== 'abandoned' ? ` · +${formatGrowth(s.stageProgress)} growth` : ''}
                        </div>
                      </div>
                      {s.state === 'abandoned' ? (
                        <Chip tone="red"><XCircle size={12} /> withered</Chip>
                      ) : s.taskStatus === 'completed' ? (
                        <Chip tone="gold"><Sparkles size={12} /> done</Chip>
                      ) : s.taskStatus === 'carried' ? (
                        <Chip tone="neutral"><CornerDownRight size={12} /> carried</Chip>
                      ) : (
                        <Chip tone="mint"><CheckCircle2 size={12} /> grown</Chip>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
