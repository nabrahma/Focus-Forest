/**
 * Crash reports: when the app breaks for someone, the server log hears about
 * it (POST /telemetry/error). Anonymous: the message, a short stack and the
 * page path, nothing typed, no account. A handful per page load at most, the
 * same error once, and never from a dev build.
 */
const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api/v1';
const MAX_PER_LOAD = 5;
const sent = new Set<string>();

export function reportError(err: unknown, kind: 'error' | 'rejection' | 'render' = 'error') {
  if (import.meta.env.DEV || sent.size >= MAX_PER_LOAD) return;
  const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : 'Non-error thrown');
  const message = `${e.name}: ${e.message}`.slice(0, 2000);
  // a dropped connection is the network, not a bug
  if (/Network Error|Failed to fetch|Load failed|AbortError|ChunkLoadError|Loading chunk/i.test(message)) return;
  if (sent.has(message)) return;
  sent.add(message);
  try {
    void fetch(`${BASE}/telemetry/error`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      keepalive: true,
      body: JSON.stringify({
        message,
        stack: e.stack?.slice(0, 8000),
        url: location.origin + location.pathname,
        release: (import.meta.env.VITE_RELEASE as string | undefined)?.slice(0, 40),
        kind,
      }),
    }).catch(() => undefined);
  } catch {
    /* reporting must never break anything */
  }
}

export function installErrorReporting() {
  window.addEventListener('error', ev => reportError(ev.error ?? ev.message, 'error'));
  window.addEventListener('unhandledrejection', ev => reportError(ev.reason, 'rejection'));
}
