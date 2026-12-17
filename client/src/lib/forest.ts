import type { SessionVariant, TaskStatus } from '../types';

// ── Timer variants (PRD 3.2) ─────────────────────────────────────────────────
// Display config only. Stage progress is always computed by the server.
export interface VariantConfig {
  id: SessionVariant;
  label: string;
  focus: number; // minutes
  shortBreak: number;
  longBreak: number;
  tagline: string;
}

export const VARIANTS: VariantConfig[] = [
  { id: 'sprint', label: 'Sprint', focus: 15, shortBreak: 3, longBreak: 10, tagline: 'Quick bursts for busy days' },
  { id: 'classic', label: 'Classic', focus: 25, shortBreak: 5, longBreak: 20, tagline: 'The original Pomodoro' },
  { id: 'deep_work', label: 'Deep Work', focus: 50, shortBreak: 10, longBreak: 30, tagline: 'Long, uninterrupted focus' },
  { id: 'flow', label: 'Flow', focus: 90, shortBreak: 15, longBreak: 45, tagline: 'One full flow state' },
];

export const SESSIONS_PER_SET = 4; // a long break follows every 4th focus session
export const POINTS_PER_TREE = 4;

export interface TimerSettings {
  variant: SessionVariant;
  customFocus: number;
  customBreak: number;
}

export function getDurations(s: TimerSettings) {
  if (s.variant === 'custom') {
    return { focus: s.customFocus, shortBreak: s.customBreak, longBreak: Math.min(60, s.customBreak * 4) };
  }
  const v = VARIANTS.find(x => x.id === s.variant) ?? VARIANTS[1];
  return { focus: v.focus, shortBreak: v.shortBreak, longBreak: v.longBreak };
}

export function variantLabel(v: SessionVariant | string) {
  return v === 'custom' ? 'Custom' : VARIANTS.find(x => x.id === v)?.label ?? 'Classic';
}

/**
 * Preview of the growth a session is worth, for display only — mirrors the
 * server's score engine (focused minutes / 25; a finished task blooms, it
 * doesn't grow). Never sent anywhere.
 */
export function growthPreview(focusMinutes: number, _status: TaskStatus = 'none') {
  return Math.round((focusMinutes / 25) * 100) / 100;
}

/** Growth points for display: at most 2 decimals, no float noise (0.8999… → 0.9). */
export function formatGrowth(n: number) {
  return String(Math.round(n * 100) / 100);
}

// ── Stages & glow (PRD 3.4 / 3.5) ────────────────────────────────────────────
export const STAGE_NAMES = ['Seed', 'Sprout', 'Sapling', 'Young Tree', 'Full Tree'] as const;
export const STAGE_BLURBS = [
  'Bare soil. Your first session plants it.',
  'A tiny shoot has broken through.',
  'Small leafy branches are reaching up.',
  'A half-grown tree with a real canopy.',
  'Daily goal met — a full-grown tree.',
] as const;
export const GLOW_NAMES = ['No glow', 'Slight shimmer', 'Faint glow', 'Strong glow', 'Full golden'] as const;

export function stageName(stage: number) {
  return STAGE_NAMES[Math.max(0, Math.min(4, Math.floor(stage)))];
}

// ── Dates — always the user's local calendar ─────────────────────────────────
const pad = (n: number) => String(n).padStart(2, '0');

/** "YYYY-MM-DD" for a Date in the browser's local timezone. */
export function toDateStr(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayStr() {
  return toDateStr(new Date());
}

/** Parse "YYYY-MM-DD" as a local-midnight Date. */
export function parseDateStr(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number) {
  const d = parseDateStr(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

/** Monday of the week containing `s`. */
export function mondayOf(s: string) {
  const d = parseDateStr(s);
  const dow = (d.getDay() + 6) % 7; // Mon = 0
  return addDays(s, -dow);
}

/** ISO-8601 week id ("2026-W39") for a local date string. */
export function isoWeekId(s: string) {
  const d = parseDateStr(s);
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${pad(week)}`;
}

export function weekDates(mondayStr: string) {
  return Array.from({ length: 7 }, (_, i) => addDays(mondayStr, i));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function monthName(m: number, long = false) {
  return (long ? MONTHS_LONG : MONTHS)[m];
}

/**
 * Dates read the way the reader's region writes them ("Sep 22" in the US,
 * "22 Sep" in the UK or India), in English, since the words around them are
 * English. Translating the app means changing this one line to navigator.language.
 */
const LOCALE = (() => {
  try {
    const lang = navigator.language || 'en-US';
    return /^en\b/i.test(lang) && Intl.DateTimeFormat.supportedLocalesOf(lang).length ? lang : 'en-US';
  } catch {
    return 'en-US';
  }
})();
const fmt = (o: Intl.DateTimeFormatOptions) => {
  try {
    return new Intl.DateTimeFormat(LOCALE, o);
  } catch {
    return null;
  }
};
const SHORT = fmt({ month: 'short', day: 'numeric' });
const LONG = fmt({ weekday: 'long', month: 'short', day: 'numeric' });

/** "Sep 22" (or "22 Sep") */
export function shortDate(s: string) {
  const d = parseDateStr(s);
  return SHORT ? SHORT.format(d) : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** "Tuesday, Sep 22" (or "Tuesday 22 Sep") */
export function longDate(s: string) {
  const d = parseDateStr(s);
  return LONG ? LONG.format(d) : `${DAYS_LONG[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function weekdayShort(s: string) {
  return DAYS[parseDateStr(s).getDay()];
}

/** "Sep 21 – 27" or "Sep 29 – Oct 5" */
export function rangeLabel(start: string, end: string) {
  const a = parseDateStr(start);
  const b = parseDateStr(end);
  const range = SHORT as (Intl.DateTimeFormat & { formatRange?: (x: Date, y: Date) => string }) | null;
  if (range?.formatRange) return range.formatRange(a, b);
  return a.getMonth() === b.getMonth()
    ? `${MONTHS[a.getMonth()]} ${a.getDate()} – ${b.getDate()}`
    : `${MONTHS[a.getMonth()]} ${a.getDate()} – ${MONTHS[b.getMonth()]} ${b.getDate()}`;
}

/** Local date of an ISO timestamp. */
export function localDateOf(iso: string) {
  return toDateStr(new Date(iso));
}

export function timeOf(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** 95 → "1h 35m" */
export function formatMinutes(minutes: number) {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** Seconds → "MM:SS" (or "H:MM:SS" past an hour) */
export function formatClock(total: number) {
  const s = Math.max(0, Math.round(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Burning the midnight oil';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Monday ("YYYY-MM-DD") of an ISO week id like "2026-W39". */
export function mondayOfWeekId(weekId: string) {
  const m = weekId.match(/^(\d{4})-W(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const week = Number(m[2]);
  const jan4 = new Date(year, 0, 4);
  const dow = (jan4.getDay() + 6) % 7; // Mon = 0
  const monday = new Date(year, 0, 4 - dow + (week - 1) * 7);
  return toDateStr(monday);
}
