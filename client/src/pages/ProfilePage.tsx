import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Camera, Check, Globe, Lock, LogOut, Mail, Pencil, ShieldCheck, Timer, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../stores/authStore';
import { useSessionStore } from '../stores/sessionStore';
import { useStatsSummary, useStreak, useTreeCalendar } from '../hooks/useForestData';
import { Avatar, Button, Chip, Segmented, Skeleton, Spinner, StatTile, Toggle } from '../components/ui';
import { PageContainer } from '../components/layout/Brand';
import { Landscape, Window } from '../components/retro';
import ForestField from '../components/forest/ForestField';
import { VARIANTS, formatMinutes, localDateOf, monthName, parseDateStr, todayStr } from '../lib/forest';
import type { SessionVariant } from '../types';

export default function ProfilePage() {
  return (
    <PageContainer fit>
      <div className="grid gap-4 lg:gap-5 lg:h-full lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="flex flex-col gap-4 lg:gap-5 lg:min-h-0">
          <IdentityWindow />
          <SettingsWindow />
        </div>
        <LifetimeForest />
      </div>
    </PageContainer>
  );
}

// ── Identity ─────────────────────────────────────────────────────────────────
function IdentityWindow() {
  const user = useAuthStore(s => s.user);
  const updateProfile = useAuthStore(s => s.updateProfile);
  const uploadAvatar = useAuthStore(s => s.uploadAvatar);
  const { data: streak } = useStreak();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setName(user?.name ?? ''), [user?.name]);

  if (!user) return null;
  const joined = parseDateStr(localDateOf(user.createdAt));

  const saveName = async () => {
    const trimmed = name.trim();
    if (!trimmed || trimmed === user.name) return setEditing(false);
    setSaving(true);
    try {
      await updateProfile({ name: trimmed });
      setEditing(false);
    } catch {
      toast.error('Could not save your name.');
    } finally {
      setSaving(false);
    }
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast.error('Use a JPEG, PNG or WebP image.');
    if (file.size > 2 * 1024 * 1024) return toast.error('Images must be under 2 MB.');
    setUploading(true);
    try {
      await uploadAvatar(file);
      toast.success('Photo updated');
    } catch {
      toast.error('Upload failed. Try another image.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Window
      title="Profile"
      bodyClassName="p-4 sm:p-5"
    >
      <div className="flex items-center gap-4">
        <button onClick={() => fileRef.current?.click()} className="relative group shrink-0 rounded-full" aria-label="Change profile photo">
          <Avatar name={user.name} url={user.avatarUrl} size={76} />
          <span className="absolute inset-0 rounded-full bg-ink/55 text-cream flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            {uploading ? <Spinner size={20} /> : <Camera size={20} />}
          </span>
          <span className="absolute -bottom-0.5 -right-0.5 w-7 h-7 bg-teal border-[2.5px] border-ink rounded-full flex items-center justify-center">
            <Camera size={12} />
          </span>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => onFile(e.target.files?.[0])} />
        </button>

        <div className="flex-1 min-w-0">
          {editing ? (
            <form
              className="flex items-center gap-1.5"
              onSubmit={e => {
                e.preventDefault();
                saveName();
              }}
            >
              <input autoFocus maxLength={50} value={name} onChange={e => setName(e.target.value)} className="ff-input !h-9 !px-2.5 !text-[14px] ff-display font-bold !shadow-neo-sm min-w-0" aria-label="Your name" />
              <button type="submit" className="ff-btn ff-btn-primary ff-btn-sm !w-9 !px-0 shrink-0" aria-label="Save name">
                {saving ? <Spinner /> : <Check size={16} />}
              </button>
              <button type="button" onClick={() => { setEditing(false); setName(user.name); }} className="ff-btn ff-btn-secondary ff-btn-sm !w-9 !px-0 shrink-0" aria-label="Cancel">
                <X size={16} />
              </button>
            </form>
          ) : (
            <button onClick={() => setEditing(true)} className="group inline-flex items-center gap-2 max-w-full">
              <span className="ff-display font-bold text-[20px] leading-tight truncate">{user.name}</span>
              <Pencil size={14} className="text-ink/40 group-hover:text-ink shrink-0" />
            </button>
          )}
          <div className="text-[12px] text-ink/60 mt-1 space-y-0.5">
            <div className="flex items-center gap-1.5 truncate">
              <Mail size={12} className="shrink-0" /> <span className="truncate">{user.email}</span>
            </div>
            <div>Growing since {monthName(joined.getMonth(), true)} {joined.getFullYear()}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mt-4">
        <div className="ff-card !shadow-neo-sm px-3.5 py-2.5 !bg-orange-soft">
          <div className="ff-label">Streak</div>
          <div className="ff-display font-bold text-[24px] leading-none mt-1">
            {streak?.currentStreak ?? 0}
            <span className="text-[12px] ml-1">days</span>
          </div>
        </div>
        <div className="ff-card !shadow-neo-sm px-3.5 py-2.5">
          <div className="ff-label">Best</div>
          <div className="ff-display font-bold text-[24px] leading-none mt-1">
            {streak?.longestStreak ?? 0}
            <span className="text-[12px] ml-1">days</span>
          </div>
        </div>
      </div>
    </Window>
  );
}

// ── Lifetime forest ──────────────────────────────────────────────────────────
function LifetimeForest() {
  const user = useAuthStore(s => s.user);
  const { data: trees, isLoading } = useTreeCalendar();
  const { data: stats } = useStatsSummary();
  const today = todayStr();
  const since = user ? localDateOf(user.createdAt) : undefined;
  const golden = (trees ?? []).filter(t => t.glowLevel >= 4).length;
  const bare = (trees ?? []).filter(t => t.isBare).length;

  return (
    <Window
      title="Your forest"
      delay={0.08}
      className="lg:min-h-0"
      bodyClassName="flex flex-col min-h-0"
      actions={
        <Link to="/zen" className="h-7 px-2 inline-flex items-center rounded-md ff-display text-[11px] font-bold hover:bg-teal-soft">
          Zen view ↗
        </Link>
      }
    >
      <div className="relative h-[300px] sm:h-[380px] lg:h-auto lg:flex-1 lg:min-h-[240px] border-b-[2.5px] border-ink overflow-hidden">
        <Landscape className="absolute inset-0">
          <div className="absolute left-3 top-3 z-10 flex flex-wrap gap-1.5">
            <Chip tone="green" className="shadow-neo-sm">{stats?.treesCompleted ?? 0} full trees</Chip>
            <Chip tone="gold" className="shadow-neo-sm">{golden} golden days</Chip>
            <Chip tone="neutral" className="shadow-neo-sm">{bare} bare days</Chip>
          </div>
          <div className="absolute inset-x-0 bottom-0 top-[18%]">
            {isLoading ? null : <ForestField trees={trees ?? []} today={today} since={since} weeks={12} />}
          </div>
        </Landscape>
      </div>
      <div className="p-3 sm:p-4 grid grid-cols-2 xl:grid-cols-4 gap-3">
        {!stats ? (
          [0, 1, 2, 3].map(i => <Skeleton key={i} className="h-[84px]" />)
        ) : (
          <>
            <StatTile compact label="Focus time" value={Math.round(stats.totalMinutes / 60)} suffix="h" hint={formatMinutes(stats.totalMinutes)} accent="teal" />
            <StatTile compact label="Trees" value={stats.treesCompleted} accent="sage" />
            <StatTile compact label="Sessions" value={stats.sessions} accent="peach" />
            <StatTile compact label="Tasks done" value={Math.round(stats.taskCompletionRate * 100)} suffix="%" accent="gold" />
          </>
        )}
      </div>
    </Window>
  );
}

// ── Settings ─────────────────────────────────────────────────────────────────
function SettingsWindow() {
  const user = useAuthStore(s => s.user);
  const updateProfile = useAuthStore(s => s.updateProfile);
  const qc = useQueryClient();
  const variant = useSessionStore(s => s.variant);
  const strict = useSessionStore(s => s.strictMode);
  const setSession = useSessionStore(s => s.set);
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  if (!user) return null;
  const tz = (() => {
    const o = user.utcOffset;
    const sign = o >= 0 ? '+' : '−';
    const h = Math.floor(Math.abs(o) / 60);
    const m = Math.abs(o) % 60;
    return `UTC${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
  })();

  const togglePrivate = async (v: boolean) => {
    setSavingPrivacy(true);
    try {
      await updateProfile({ isPrivate: v });
      qc.invalidateQueries({ queryKey: ['leaderboard'] });
    } catch {
      toast.error('Could not update privacy.');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const options = [...VARIANTS.map(v => ({ value: v.id, label: v.label.replace('Deep Work', 'Deep') })), { value: 'custom' as SessionVariant, label: 'Custom' }];

  return (
    <Window title="Settings" delay={0.05} className="lg:flex-1 lg:min-h-0" bodyClassName="ff-scroll px-4 sm:px-5 py-2">
      <SettingRow icon={<Lock size={15} />} title="Private mode" body="Hide your name and trees from the leaderboard. Groups still see you.">
        <Toggle checked={user.isPrivate} onChange={togglePrivate} label="Private mode" disabled={savingPrivacy} />
      </SettingRow>
      <SettingRow icon={<ShieldCheck size={15} />} title="Deep Focus" body="Leaving the tab for 10+ seconds during a session withers it.">
        <Toggle checked={strict} onChange={v => setSession({ strictMode: v })} label="Deep Focus" />
      </SettingRow>
      <SettingRow icon={<Timer size={15} />} title="Default timer" body="Used when you press Start." stacked>
        <div className="max-w-full overflow-x-auto pb-1">
          <Segmented layoutId="default-variant" size="sm" value={variant} onChange={v => setSession({ variant: v })} options={options} />
        </div>
      </SettingRow>
      <SettingRow icon={<Globe size={15} />} title="Timezone" body="Your tree resets at local midnight.">
        <Chip tone="neutral">{tz}</Chip>
      </SettingRow>
      <div className="py-3">
        <Button variant="secondary" size="sm" block icon={<LogOut size={14} />} onClick={() => useAuthStore.getState().logout()}>
          Log out
        </Button>
      </div>
    </Window>
  );
}

function SettingRow({ icon, title, body, children, stacked }: { icon?: React.ReactNode; title: string; body: string; children: React.ReactNode; stacked?: boolean }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={stacked ? 'py-3 border-b-2 border-dashed border-ink/15 space-y-2.5' : 'flex items-center justify-between gap-3 py-3 border-b-2 border-dashed border-ink/15'}>
      <div className="flex gap-2.5 min-w-0">
        {icon && <span className="w-8 h-8 rounded-lg border-2 border-ink bg-teal-soft inline-flex items-center justify-center shrink-0">{icon}</span>}
        <div className="min-w-0">
          <div className="ff-display font-bold text-[13px]">{title}</div>
          <div className="text-[12px] text-ink/60 leading-snug">{body}</div>
        </div>
      </div>
      <div className="shrink-0">{children}</div>
    </motion.div>
  );
}
