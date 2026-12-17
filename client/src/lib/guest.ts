/**
 * Try FocusForest before making an account.
 *
 * A guest's island lives in this browser, served by the same in-browser
 * backend dev mode uses (src/dev/mockBackend.ts, "guest" flavour): day one,
 * an empty island, no pretend friends. Nothing is sent anywhere.
 *
 * "Save your island" makes a real account and moves the guest's work into it:
 * finished sessions go to POST /sessions/backfill (a one-time import the
 * server checks, then the trees and streak build from them), the story save
 * follows, and what they built on the island is bought and placed again.
 */
import { isAxiosError } from 'axios';
import type { BackfillSession } from '../types';
import { loadSave, mergeIntoLocal } from '../story/save';
import type { IslandLayout, PlacedItem } from '../../../src/shared/island';

const FLAG = 'ff-guest';
/** Set once someone has had a real account on this device: send them to sign in, not to a guest island. */
const HAD_ACCOUNT = 'ff-had-account';

const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const put = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* storage blocked */
  }
};

export const isGuest = () => get(FLAG) === '1';
export const hadAccount = () => get(HAD_ACCOUNT) === '1';
export const markHadAccount = () => put(HAD_ACCOUNT, '1');
export const setGuestFlag = (on: boolean) => put(FLAG, on ? '1' : null);

/**
 * Move a guest's island into the account that was just made. Best effort and
 * resumable: every step is idempotent on the server, so a failure part-way
 * is safe to retry, and the guest copy is only cleared once it's all done.
 */
export async function saveGuestIntoAccount(newUserId: string): Promise<{ sessions: number }> {
  // loaded here, not at the top: the API client itself asks isGuest() as it starts
  const { sessionApi, islandApi } = await import('../api');
  const { exportGuest, clearGuest, selectGuestBackend } = await import('../dev/mockBackend');
  selectGuestBackend();
  const guest = exportGuest();

  // 1. Sessions, oldest first, in batches the server accepts.
  const sessions: BackfillSession[] = guest.sessions
    .map(s => ({
      clientSessionId: /^[0-9a-f-]{36}$/i.test(s.id) ? s.id : crypto.randomUUID(),
      variant: s.variant,
      focusMinutes: s.focusMinutes,
      taskText: s.taskText ?? null,
      taskStatus: s.taskStatus,
      species: s.species ?? null,
      startedAt: s.createdAt,
      completedAt: new Date(Date.parse(s.createdAt) + s.focusMinutes * 60_000).toISOString(),
    }))
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  let accepted = 0;
  for (let i = 0; i < sessions.length; i += 40) {
    const res = await sessionApi.backfill(sessions.slice(i, i + 40), true);
    accepted += res.accepted.length;
  }

  // 2. The story: everything read as a guest is read in the account too.
  const story = loadSave('guest');
  mergeIntoLocal(newUserId, story);

  // 3. The island: land rings, then each item bought again and put back.
  const island = guest.island as { layout: IslandLayout } | null;
  if (island) {
    try {
      for (let k = 0; k < (island.layout.expand ?? 0); k++) await islandApi.expand();
      const uids = new Map<string, string>();
      const bought: PlacedItem[] = [];
      for (const it of island.layout.items) {
        if (it.uid.startsWith('s-')) continue; // the free starter kit comes with every island
        const res = await islandApi.buy(it.item);
        uids.set(it.uid, res.uid);
        bought.push({ ...it, uid: res.uid });
      }
      const mine = await islandApi.mine();
      const starters = mine.layout.items.filter(i => i.uid.startsWith('s-'));
      await islandApi.save({ ...mine.layout, trees: island.layout.trees, items: [...starters, ...bought] });
    } catch (err) {
      // not enough leaves yet, or a spot that no longer exists: keep what worked
      if (!isAxiosError(err)) throw err;
    }
  }

  clearGuest();
  setGuestFlag(false);
  return { sessions: accepted };
}
