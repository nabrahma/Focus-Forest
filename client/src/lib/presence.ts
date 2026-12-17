/**
 * Being there for a session, without punishing the wrong things.
 *
 *  - The screen stays awake while you focus (Wake Lock), so a phone propped
 *    up or face-down never locks itself and "leaves".
 *  - Time away is added up over the whole session and judged at the end, not
 *    on a single 10-second slip: peeking at the timer is never worse than
 *    ignoring it. Only Deep Focus (opt-in) acts on it.
 *  - When a phase ends you hear it, feel it and, with permission, see it.
 */
import { sfxComplete } from './sfx';

// ── Wake Lock ────────────────────────────────────────────────────────────────
type Sentinel = { release: () => Promise<void>; released?: boolean };
let lock: Sentinel | null = null;

export async function keepAwake(on: boolean) {
  const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } };
  if (!on) {
    const l = lock;
    lock = null;
    await l?.release().catch(() => undefined);
    return;
  }
  if (!nav.wakeLock || document.hidden || (lock && !lock.released)) return;
  try {
    lock = await nav.wakeLock.request('screen');
  } catch {
    /* low battery, or not allowed: the session still runs */
  }
}

// ── Time away ────────────────────────────────────────────────────────────────
/** How much of a session Deep Focus lets you spend away, in total. */
export function awayAllowance(phaseSeconds: number) {
  return Math.max(60_000, phaseSeconds * 1000 * 0.2);
}

/** Total time hidden so far, counting a hidden stretch still going on. */
export function awayTotal(s: { hiddenMs: number; hiddenSince: number | null }, now = Date.now()) {
  return s.hiddenMs + (s.hiddenSince ? Math.max(0, now - s.hiddenSince) : 0);
}

export const fmtAway = (ms: number) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${s % 60 ? ` ${s % 60}s` : ''}`;
};

// ── Alerts ───────────────────────────────────────────────────────────────────
export const alertsSupported = () => typeof window !== 'undefined' && 'Notification' in window;
export const alertsAllowed = () => alertsSupported() && Notification.permission === 'granted';

/** Ask once, at a moment that makes sense ("chime when the next one ends?"). */
export async function askForAlerts() {
  if (!alertsSupported()) return false;
  if (Notification.permission === 'denied') return false;
  const ok = Notification.permission === 'granted' || (await Notification.requestPermission()) === 'granted';
  if (ok) void subscribePush();
  return ok;
}

const b64 = (s: string) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};

/**
 * Let the server ring this device when a session ends, even with the screen
 * locked and the page asleep (Web Push). Quietly does nothing where push
 * isn't available: no service worker, no server key, or a guest island.
 */
export async function subscribePush() {
  try {
    if (!alertsAllowed() || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
    const { isGuest } = await import('./guest');
    if (isGuest()) return;
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    const { pushApi } = await import('../api');
    const key = await pushApi.key();
    if (!key) return;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }));
    const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
    await pushApi.subscribe(json);
  } catch {
    /* the in-page chime still works */
  }
}

/** A phase ended: a chime, a buzz, and a notification if you're elsewhere. */
export async function ring(title: string, body: string) {
  sfxComplete();
  try {
    navigator.vibrate?.([180, 90, 180]);
  } catch {
    /* no vibration motor, or not allowed */
  }
  if (!document.hidden || !alertsAllowed()) return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const opts = { body, icon: '/icon-192.png', badge: '/favicon.png', tag: 'ff-phase', renotify: true } as NotificationOptions;
    if (reg) await reg.showNotification(title, opts);
    else new Notification(title, opts);
  } catch {
    /* the chime already played */
  }
}
