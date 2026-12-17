import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, Download, LogOut, Pencil, X } from 'lucide-react';
import { useInstall } from '../lib/pwa';
import { useIsMobile } from '../hooks/useIsMobile';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../stores/authStore';
import { useSessionStore } from '../stores/sessionStore';
import { useMyIsland, useSessions, useStatsSummary, useStreak, useTreeCalendar } from '../hooks/useForestData';
import { Link } from 'react-router-dom';
import Sprite from '../components/pixel/Sprite';
import { drawNavIcon } from '../world/icons';
import { Leaves } from '../components/island/BuildPanel';
import { Avatar, Band, Button, Modal, Spinner, Stat, Toggle } from '../components/ui';
import { authApi } from '../api';
import DayCard, { RARITIES, rarityOf } from '../components/pixel/DayCard';
import { useDayNumber } from '../components/garden/DayModal';
import { addDays, formatMinutes, localDateOf, mondayOf, monthName, parseDateStr, todayStr, weekDates, weekdayShort } from '../lib/forest';
import { openGrowthGuide } from '../components/garden/GrowthGuide';
import { alertsSupported, askForAlerts } from '../lib/presence';
import { setReadable, useReadable } from '../lib/readable';
import { isGuest } from '../lib/guest';
import { Clip, Screws, Tape } from '../components/pixel/Decor';

/**
 * Me — who you are on the board, your settings and your rarest card, side by
 * side in one screen on desktop (no scrolling); stacked on phones.
 */
export default function MePage() {
  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-6 pt-5 pb-[calc(var(--ff-bottom)+20px)] md:pb-5 md:h-[calc(100dvh-var(--ff-top)-var(--ff-bottom))]">
      <div className="grid gap-5 md:h-full md:grid-cols-[minmax(0,330px)_minmax(0,1fr)_auto] md:items-start md:content-center">
        <Identity />
        <Settings />
        <div className="flex flex-col gap-5 md:overflow-y-auto md:max-h-[calc(100dvh-var(--ff-top)-var(--ff-bottom)-40px)]">
          <WeekMirror />
          <Showcase />
        </div>
      </div>
    </div>
  );
}

function Identity() {
  const user = useAuthStore(s => s.user);
  const updateProfile = useAuthStore(s => s.updateProfile);
  const uploadAvatar = useAuthStore(s => s.uploadAvatar);
  const { data: streak } = useStreak();
  const { data: summary } = useStatsSummary();
  const { data: island } = useMyIsland();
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

  const trees = summary?.treesCompleted ?? 0;
  return (
    <section className="ff-panel relative flex flex-col max-md:mt-6">
      <Clip />
      <div className="flex items-center gap-4 px-4 pt-4 pb-4">
        <button onClick={() => fileRef.current?.click()} className="relative group shrink-0" aria-label="Change profile photo">
          <Avatar name={user.name} url={user.avatarUrl} size={72} />
          <span className="absolute inset-0 bg-ink/70 text-lime flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity">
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
              <input className="ff-input h-11! text-[22px]!" value={name} maxLength={50} onChange={e => setName(e.target.value)} autoFocus aria-label="Your name" />
              <Button type="submit" size="sm" loading={saving} aria-label="Save name" icon={<Check size={16} />} />
              <Button type="button" size="sm" variant="secondary" onClick={() => setEditing(false)} aria-label="Cancel" icon={<X size={16} />} />
            </form>
          ) : (
            <button onClick={() => setEditing(true)} className="group flex items-center gap-2 max-w-full text-left">
              <h1 className="ff-title text-[30px]! truncate">{user.name}</h1>
              <Pencil size={16} className="text-ink-muted group-hover:text-ink shrink-0" />
            </button>
          )}
          <p className="font-mono text-[11px] text-ink-muted mt-1.5 truncate">{user.email}</p>
          <p className="font-mono text-[11px] text-ink-muted truncate">
            growing since {monthName(joined.getMonth())} {joined.getFullYear()}
          </p>
        </div>
      </div>
      <Band>
        {streak?.currentStreak ?? 0} day streak + {trees} full trees = {trees >= 30 ? 'old growth' : trees >= 7 ? 'a real forest' : 'a forest in progress'}
      </Band>
      <div className="grid grid-cols-3 gap-4 px-4 py-4 border-t-[3px] border-ink">
        <Stat label="Streak" value={streak?.currentStreak ?? 0} suffix="d" tone="cobalt" />
        <Stat label="Best" value={streak?.longestStreak ?? 0} suffix="d" />
        <Stat label="Full trees" value={trees} tone="cobalt" />
      </div>
      {summary && (
        <div className="grid grid-cols-2 gap-4 px-4 pb-4">
          <Stat label="Focused" value={Math.round(summary.totalMinutes / 60)} suffix="h" />
          <Stat label="Sessions" value={summary.sessions} />
        </div>
      )}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-t-[3px] border-ink">
        {island ? (
          <Link to="/forest" className="group flex items-center gap-3 min-w-0" title="Your island">
            <Leaves n={island.leaves.balance} />
            <span className="font-mono text-[11px] text-ink-muted whitespace-nowrap group-hover:text-cobalt">
              island <b className="text-cobalt">{island.score.total}</b> pts ▸
            </span>
          </Link>
        ) : (
          <span />
        )}
        {isGuest() ? (
          <Link to="/signup" className="ff-btn ff-btn-primary ff-btn-sm">
            Save your island
          </Link>
        ) : (
          <Button variant="secondary" size="sm" icon={<LogOut size={14} />} onClick={() => useAuthStore.getState().logout()}>
            Log out
          </Button>
        )}
      </div>
    </section>
  );
}

function Settings() {
  const user = useAuthStore(s => s.user);
  const updateProfile = useAuthStore(s => s.updateProfile);
  const qc = useQueryClient();
  const strict = useSessionStore(s => s.strictMode);
  const autoNext = useSessionStore(s => s.autoNext);
  const readable = useReadable();
  const [alerts, setAlerts] = useState(() => (alertsSupported() ? Notification.permission : 'unsupported'));
  const sound = useSessionStore(s => s.sound);
  const setSession = useSessionStore(s => s.set);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const pwa = useInstall();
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
    <section className="ff-panel relative px-6 pt-5 pb-5 sm:py-4 min-h-0 md:overflow-y-auto md:max-h-[calc(100dvh-var(--ff-top)-var(--ff-bottom)-40px)]">
      <Screws />
      <div className="flex items-center justify-between">
        <h2 className="ff-h2">Settings</h2>
        <Sprite buf={drawNavIcon('gear')} scale={2} className="-my-1" />
      </div>
      <div className="divide-y-2 divide-ink/15">
        <Row title="Private mode" body="Hide your name and trees from the global board. Your squads still see you.">
          <Toggle checked={user.isPrivate} onChange={togglePrivate} label="Private mode" disabled={savingPrivacy} />
        </Row>
        <Row title="Readable text" body="Swap the pixel font for one designed to be easy to read. Numbers and art stay pixel.">
          <Toggle checked={readable} onChange={setReadable} label="Readable text" />
        </Row>
        <Row title="Sounds" body="Soft chiptune plucks as your tree grows, and Mio's voice blips.">
          <Toggle checked={sound} onChange={v => setSession({ sound: v })} label="Sounds" />
        </Row>
        <Row title="Deep Focus" body="Optional. More than a fifth of a session in other apps or tabs wilts it. Phone down is fine.">
          <Toggle checked={strict} onChange={v => setSession({ strictMode: v })} label="Deep Focus" />
        </Row>
        <Row title="Keep going after breaks" body="Start the next session by itself when a break ends. Off: you start it.">
          <Toggle checked={autoNext} onChange={v => setSession({ autoNext: v })} label="Keep going after breaks" />
        </Row>
        {alerts !== 'unsupported' && (
          <Row
            title="Session alerts"
            body={alerts === 'denied' ? 'Blocked in your browser settings. Allow notifications for this site to turn them on.' : 'A chime and a notification when a session or break ends, even in another tab.'}
          >
            {alerts === 'granted' ? (
              <span className="ff-chip bg-lime">On</span>
            ) : (
              <Button size="sm" variant="secondary" disabled={alerts === 'denied'} onClick={() => void askForAlerts().then(ok => setAlerts(ok ? 'granted' : 'denied'))}>
                Turn on
              </Button>
            )}
          </Row>
        )}
        {pwa.kind === 'prompt' && (
          <Row title="Install the app" body="Open FocusForest from your home screen or dock, full screen, no browser bar.">
            <Button size="sm" icon={<Download size={14} />} onClick={() => void pwa.install()}>
              Install
            </Button>
          </Row>
        )}
        {pwa.kind === 'ios' && (
          <Row title="Install the app" body="In Safari, tap Share, then “Add to Home Screen”.">
            <span className="ff-chip">iOS</span>
          </Row>
        )}
        <Row title="How growing works" body="Growth, stages, blooms, streaks and ranks, on one card.">
          <Button size="sm" variant="secondary" onClick={openGrowthGuide}>
            Open
          </Button>
        </Row>
        <Row title="Timezone" body="Your tree resets at local midnight. Follows this device.">
          <span className="ff-chip">{tz}</span>
        </Row>
        <YourData />
      </div>
    </section>
  );
}

/** Download everything, or delete it. A guest can only start over: their island never left this browser. */
function YourData() {
  const guest = isGuest();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const blob = await authApi.exportData();
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), { href: url, download: `focusforest-${new Date().toISOString().slice(0, 10)}.json` });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('Could not prepare your data. Try again in a minute.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await useAuthStore.getState().deleteAccount();
    } catch {
      toast.error('Could not delete the account. Nothing was removed; try again.');
      setDeleting(false);
    }
  };

  const word = guest ? 'START OVER' : 'DELETE';
  return (
    <>
      {!guest && (
        <Row title="Download my data" body="Your sessions, trees, island and settings, as one JSON file.">
          <Button size="sm" variant="secondary" loading={busy} icon={<Download size={14} />} onClick={() => void download()}>
            Download
          </Button>
        </Row>
      )}
      <Row
        title={guest ? 'Start over' : 'Delete account'}
        body={guest ? 'Clear this island from this browser and begin again on day one.' : 'Removes your account, sessions, trees and island for good. Squads you lead pass to another member.'}
      >
        <Button size="sm" variant="secondary" className="text-[#B3261E]!" onClick={() => (setTyped(''), setConfirming(true))}>
          {guest ? 'Start over' : 'Delete'}
        </Button>
      </Row>
      <Modal
        open={confirming}
        onClose={() => !deleting && setConfirming(false)}
        eyebrow={guest ? 'Start over' : 'Delete account'}
        title={guest ? 'Clear this island?' : 'Delete everything?'}
        width={420}
        footer={
          <div className="flex gap-3 justify-end">
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={deleting}>
              Keep it
            </Button>
            <Button className="bg-[#B3261E]! text-paper!" loading={deleting} disabled={typed.trim().toUpperCase() !== word} onClick={() => void remove()}>
              {guest ? 'Start over' : 'Delete forever'}
            </Button>
          </div>
        }
      >
        <p className="text-[15px] leading-snug">
          {guest
            ? 'Every tree, leaf and chapter on this guest island goes. This cannot be undone.'
            : 'Your account, every session, tree, leaf and chapter go, now and for good. Download your data first if you want a copy.'}
        </p>
        <label className="block mt-4">
          <span className="ff-label">Type {word} to confirm</span>
          <input className="ff-input mt-2" value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
        </label>
      </Modal>
    </>
  );
}

function Row({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <div className="text-[18px] leading-none">{title}</div>
        <div className="text-[13px] text-ink-muted mt-1.5 leading-snug">{body}</div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/**
 * This week, held up against your own last week and nobody else's. A lighter
 * week is said plainly and without blame: rest is part of it.
 */
function WeekMirror() {
  const today = todayStr();
  const monday = mondayOf(today);
  const lastMonday = addDays(monday, -7);
  const { data } = useSessions({ startDate: lastMonday, endDate: today, limit: 200 });
  const week = useMemo(() => {
    const days = weekDates(monday);
    const minutes = new Map<string, number>(days.map(d => [d, 0]));
    let sessions = 0;
    let blooms = 0;
    let last = 0;
    let lastSoFar = 0; // last week up to the same weekday, for a fair comparison
    const dow = days.indexOf(today);
    for (const x of data?.sessions ?? []) {
      if (x.state === 'abandoned' || !x.focusMinutes) continue;
      const day = localDateOf(x.createdAt);
      if (day >= monday) {
        minutes.set(day, (minutes.get(day) ?? 0) + x.focusMinutes);
        sessions++;
        if (x.taskStatus === 'completed') blooms++;
      } else if (day >= lastMonday) {
        last += x.focusMinutes;
        if (day <= addDays(lastMonday, dow)) lastSoFar += x.focusMinutes;
      }
    }
    const total = [...minutes.values()].reduce((a, b) => a + b, 0);
    const best = [...minutes.entries()].reduce((a, b) => (b[1] > a[1] ? b : a));
    return { days, minutes, total, sessions, blooms, last, lastSoFar, best, active: [...minutes.values()].filter(m => m > 0).length };
  }, [data, monday, lastMonday, today]);

  if (!data) return null;
  const peak = Math.max(30, ...week.minutes.values());
  const diff = week.total - week.lastSoFar;
  const line =
    week.last === 0 && week.total === 0
      ? 'A new week. One session starts it.'
      : week.last === 0
        ? 'Your first week on the board. Everything here is new growth.'
        : diff >= 10
          ? `${formatMinutes(diff)} more than this point last week.`
          : diff <= -10
            ? 'A lighter week so far. Rest days count as part of growing.'
            : 'About the same as this point last week. Steady.';

  return (
    <section className="ff-panel relative px-4 pt-4 pb-4 w-full md:w-[384px]">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="ff-label">This week</h2>
        <span className="font-mono text-[11px] text-ink-muted">vs your last week</span>
      </div>
      <div className="flex items-end justify-between gap-4 mt-3">
        <div className="ff-title text-[30px]! leading-none text-cobalt">{formatMinutes(week.total)}</div>
        <div className="flex items-end gap-1 h-12" aria-hidden>
          {week.days.map(d => {
            const m = week.minutes.get(d) ?? 0;
            return (
              <div key={d} className="flex flex-col items-center gap-1">
                <div
                  className={`w-4 border-2 border-ink ${d === today ? 'bg-lime' : m ? 'bg-cobalt' : 'bg-paper'}`}
                  style={{ height: `${Math.max(4, Math.round((m / peak) * 36))}px` }}
                />
                <span className="font-mono text-[11px] leading-none text-ink-muted">{weekdayShort(d)[0]}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="font-mono text-[12px] text-ink-muted mt-2">
        {week.active} {week.active === 1 ? 'day' : 'days'} · {week.sessions} {week.sessions === 1 ? 'session' : 'sessions'} · {week.blooms} {week.blooms === 1 ? 'bloom' : 'blooms'}
      </div>
      <p className="text-[14px] leading-snug mt-3 pt-3 border-t-2 border-ink/15">
        {line}
        {week.best[1] > 0 && (
          <span className="text-ink-muted">
            {' '}
            Best day: {weekdayShort(week.best[0])}, {formatMinutes(week.best[1])}.
          </span>
        )}
      </p>
    </section>
  );
}

/** Your rarest card (most recent among equals) — the flex on your profile. */
function Showcase() {
  const { data: trees } = useTreeCalendar();
  const dayNumber = useDayNumber();
  const mobile = useIsMobile();
  const best = useMemo(() => {
    const grown = (trees ?? []).filter(t => t.totalSessions > 0);
    if (!grown.length) return null;
    const tier = (t: (typeof grown)[number]) => RARITIES.indexOf(rarityOf(t));
    return grown.reduce((a, b) => (tier(b) > tier(a) || (tier(b) === tier(a) && b.date > a.date) ? b : a));
  }, [trees]);
  if (!best) return null;
  return (
    <section className="flex flex-col items-center md:items-start">
      <div className="ff-label mb-5">Rarest card · {rarityOf(best).name}</div>
      <div className="relative">
        <Tape />
        <DayCard day={best} number={dayNumber(best.date)} scale={mobile ? Math.min(2, (window.innerWidth - 62) / 192) : 2} tilt />
      </div>
    </section>
  );
}
