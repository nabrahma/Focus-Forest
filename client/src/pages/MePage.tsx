import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, LogOut, Pencil, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../stores/authStore';
import { useSessionStore } from '../stores/sessionStore';
import { useStatsSummary, useStreak, useTreeCalendar } from '../hooks/useForestData';
import { Avatar, Button, Spinner, Stat, Toggle } from '../components/ui';
import { PageContainer } from '../components/layout/Brand';
import DayCard, { RARITIES, rarityOf } from '../components/pixel/DayCard';
import { useDayNumber } from '../components/garden/DayModal';
import { localDateOf, monthName, parseDateStr } from '../lib/forest';

/** Me — who you are on the board, your best card, and a handful of settings. */
export default function MePage() {
  return (
    <PageContainer narrow>
      <Identity />
      <div className="grid md:grid-cols-[minmax(0,1fr)_auto] gap-8 mt-8 items-start">
        <Settings />
        <Showcase />
      </div>
    </PageContainer>
  );
}

function Identity() {
  const user = useAuthStore(s => s.user);
  const updateProfile = useAuthStore(s => s.updateProfile);
  const uploadAvatar = useAuthStore(s => s.uploadAvatar);
  const { data: streak } = useStreak();
  const { data: summary } = useStatsSummary();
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
    <section>
      <div className="flex items-center gap-4 sm:gap-5">
        <button onClick={() => fileRef.current?.click()} className="relative group shrink-0 rounded-px" aria-label="Change profile photo">
          <Avatar name={user.name} url={user.avatarUrl} size={84} />
          <span className="absolute inset-0 rounded-px bg-night-900/70 text-fog flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity">
            {uploading ? <Spinner size={20} /> : <Camera size={20} />}
          </span>
        </button>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => onFile(e.target.files?.[0])} />
        <div className="min-w-0 flex-1">
          {editing ? (
            <form
              className="flex items-center gap-2"
              onSubmit={e => {
                e.preventDefault();
                void saveName();
              }}
            >
              <input className="ff-input !h-11 font-pixel !text-[20px]" value={name} maxLength={50} onChange={e => setName(e.target.value)} autoFocus aria-label="Your name" />
              <Button type="submit" size="sm" loading={saving} aria-label="Save name" icon={<Check size={16} />} />
              <Button type="button" size="sm" variant="secondary" onClick={() => setEditing(false)} aria-label="Cancel" icon={<X size={16} />} />
            </form>
          ) : (
            <button onClick={() => setEditing(true)} className="group flex items-center gap-2 max-w-full text-left">
              <h1 className="ff-h1 truncate">{user.name}</h1>
              <Pencil size={16} className="text-fog-dim group-hover:text-fog shrink-0" />
            </button>
          )}
          <p className="font-mono text-[12px] text-fog-muted mt-1.5 truncate">
            {user.email} · growing since {monthName(joined.getMonth())} {joined.getFullYear()}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-5 mt-7 pt-6 border-t-2 border-night-700">
        <Stat label="Streak" value={streak?.currentStreak ?? 0} suffix="d" tone="ember" />
        <Stat label="Best streak" value={streak?.longestStreak ?? 0} suffix="d" />
        <Stat label="Full trees" value={summary?.treesCompleted ?? 0} tone="mint" />
      </div>
    </section>
  );
}

function Settings() {
  const user = useAuthStore(s => s.user);
  const updateProfile = useAuthStore(s => s.updateProfile);
  const qc = useQueryClient();
  const strict = useSessionStore(s => s.strictMode);
  const setSession = useSessionStore(s => s.set);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  if (!user) return null;

  const tz = (() => {
    const o = user.utcOffset;
    const h = Math.floor(Math.abs(o) / 60);
    const m = Math.abs(o) % 60;
    return `UTC${o >= 0 ? '+' : '−'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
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

  return (
    <section>
      <h2 className="ff-h2 mb-2">Settings</h2>
      <div className="divide-y-2 divide-night-700">
        <Row title="Private mode" body="Hide your name and trees from the global board. Your squads still see you.">
          <Toggle checked={user.isPrivate} onChange={togglePrivate} label="Private mode" disabled={savingPrivacy} />
        </Row>
        <Row title="Deep Focus" body="Leaving the tab for 10+ seconds during a session withers it.">
          <Toggle checked={strict} onChange={v => setSession({ strictMode: v })} label="Deep Focus" />
        </Row>
        <Row title="Timezone" body="Your tree resets at local midnight. Follows this device.">
          <span className="font-mono text-[12px] text-fog-muted">{tz}</span>
        </Row>
      </div>
      <Button variant="secondary" size="sm" className="mt-6" icon={<LogOut size={14} />} onClick={() => useAuthStore.getState().logout()}>
        Log out
      </Button>
    </section>
  );
}

function Row({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="min-w-0">
        <div className="font-pixel text-[17px]">{title}</div>
        <div className="text-[13px] text-fog-muted mt-0.5 leading-snug">{body}</div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** Your rarest card (most recent among equals) — the flex on your profile. */
function Showcase() {
  const { data: trees } = useTreeCalendar();
  const dayNumber = useDayNumber();
  const best = useMemo(() => {
    const grown = (trees ?? []).filter(t => t.totalSessions > 0);
    if (!grown.length) return null;
    const tier = (t: (typeof grown)[number]) => RARITIES.indexOf(rarityOf(t));
    return grown.reduce((a, b) => (tier(b) > tier(a) || (tier(b) === tier(a) && b.date > a.date) ? b : a));
  }, [trees]);
  if (!best) return null;
  return (
    <section className="flex flex-col items-center md:items-start">
      <div className="ff-label mb-3">Rarest card</div>
      <DayCard day={best} number={dayNumber(best.date)} scale={3} tilt />
    </section>
  );
}
