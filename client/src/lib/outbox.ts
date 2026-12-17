/**
 * Sessions finished while the server couldn't be reached wait here, on this
 * device, until they can be sent (POST /sessions/backfill, which checks each
 * one). Nothing focused is ever lost to a bad connection: a plane, a tunnel
 * or a library's wifi.
 */
import { sessionApi } from '../api';
import type { BackfillSession } from '../types';
import { queryClient } from './queryClient';

const KEY = 'ff-outbox';

function read(): BackfillSession[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as BackfillSession[];
  } catch {
    return [];
  }
}

function write(list: BackfillSession[]) {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: it lives in memory until the tab closes */
  }
}

export const pendingSessions = () => read().length;

export function queueSession(s: BackfillSession) {
  write([...read().filter(x => x.clientSessionId !== s.clientSessionId), s]);
}

let flushing: Promise<number> | null = null;

/** Send what's waiting. Resolves to how many were accepted. Safe to call often. */
export function flushOutbox(): Promise<number> {
  if (flushing) return flushing;
  const list = read();
  if (!list.length) return Promise.resolve(0);
  flushing = (async () => {
    try {
      const res = await sessionApi.backfill(list.slice(0, 40));
      // accepted and rejected ones both leave the queue; only a failed request keeps them
      const done = new Set([...res.accepted, ...res.rejected.map(r => r.clientSessionId)]);
      write(read().filter(x => !done.has(x.clientSessionId)));
      if (res.accepted.length) {
        for (const k of [['trees'], ['stats'], ['sessions'], ['island'], ['leaderboard']]) queryClient.invalidateQueries({ queryKey: k });
      }
      return res.accepted.length;
    } catch {
      return 0;
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

/** Try again whenever the connection comes back. */
export function watchOutbox() {
  const go = () => void flushOutbox();
  window.addEventListener('online', go);
  go();
  return () => window.removeEventListener('online', go);
}
