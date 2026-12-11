import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { islandApi } from '../api';
import { getErrorCode } from '../lib/apiError';
import type { IslandLayout, ItemId, MyIsland } from '../types';
import { CATALOG_BY_ID } from '../../../src/shared/island';
import type { Carry } from './renderer';
import { CABIN_CLEAR, type World } from './world';

const key = (i: number, j: number) => `${i},${j}`;

/**
 * Build mode, the page's side: the working copy of the layout, what is
 * picked up, the placement rules, and saving (optimistic, rolled back if the
 * server says no). Buying puts the new item straight into your hand.
 */
export function useBuilder(mine: MyIsland | undefined) {
  const [working, setWorking] = useState<IslandLayout | null>(null);
  const [carry, setCarry] = useState<Carry | null>(null);
  const [busy, setBusy] = useState(false);
  return { working, setWorking, carry, setCarry, busy, setBusy, layout: working ?? mine?.layout ?? null };
}
export type BuilderState = ReturnType<typeof useBuilder>;

/** The rules and actions, once the island built from `b.layout` exists. */
export function useBuildTools(world: World | null, b: BuilderState) {
  const qc = useQueryClient();
  const { setWorking, carry, setCarry, setBusy, layout } = b;

  /** Who stands on each tile right now. */
  const occupant = useMemo(() => {
    const m = new Map<string, string>();
    if (!world) return m;
    for (const [i, j] of CABIN_CLEAR) m.set(key(i, j), 'cabin');
    for (const p of world.plots) m.set(key(p.i, p.j), `tree:${p.date}`);
    for (const it of layout?.items ?? []) if (it.at) m.set(key(it.at[0], it.at[1]), `item:${it.uid}`);
    return m;
  }, [world, layout]);

  const canPlace = useCallback(
    (i: number, j: number) => {
      if (!world || !carry) return false;
      const ground = world.tiles.get(key(i, j));
      if (!ground) return false; // that's sky
      const who = occupant.get(key(i, j));
      const me = carry.kind === 'tree' ? `tree:${carry.date}` : `item:${carry.uid}`;
      return !who || who === me;
    },
    [world, carry, occupant]
  );

  /** Every tree's tile, written down, so building never shifts the others. */
  const materialized = useCallback(
    (l: IslandLayout): IslandLayout => ({ ...l, trees: Object.fromEntries((world?.plots ?? []).map(p => [p.date, [p.i, p.j] as [number, number]])) }),
    [world]
  );

  const commit = useCallback(
    async (next: IslandLayout) => {
      setWorking(next);
      try {
        const saved = await islandApi.save(next);
        qc.setQueryData(['island', 'me'], saved);
      } catch (e) {
        toast.error(getErrorCode(e) === 'CONFLICT' ? 'Your island changed elsewhere. Reloaded it.' : 'Couldn’t save that move.');
        await qc.invalidateQueries({ queryKey: ['island', 'me'] });
      } finally {
        setWorking(null);
      }
    },
    [qc, setWorking]
  );

  const drop = useCallback(
    (i: number, j: number) => {
      if (!layout || !carry) return;
      if (!canPlace(i, j)) {
        toast('Something is already there, or it’s off the island.', { icon: '✋', id: 'build-blocked' });
        return;
      }
      const base = materialized(layout);
      const next: IslandLayout =
        carry.kind === 'tree'
          ? { ...base, trees: { ...base.trees, [carry.date]: [i, j] } }
          : { ...base, items: base.items.map(it => (it.uid === carry.uid ? { ...it, at: [i, j] } : it)) };
      setCarry(null);
      void commit(next);
    },
    [layout, carry, canPlace, materialized, commit, setCarry]
  );

  /** Put the carried item away (it stays yours, off the island). */
  const store = useCallback(() => {
    if (!layout || carry?.kind !== 'item') return;
    const base = materialized(layout);
    const uid = carry.uid;
    setCarry(null);
    void commit({ ...base, items: base.items.map(it => (it.uid === uid ? { ...it, at: null } : it)) });
  }, [layout, carry, materialized, commit, setCarry]);

  const sell = useCallback(
    async (uid: string) => {
      setBusy(true);
      try {
        // write tree positions down first, so selling never shifts trees
        if (layout) await islandApi.save(materialized(layout));
        const res = await islandApi.sell(uid);
        qc.setQueryData(['island', 'me'], res);
        setCarry(null);
      } catch {
        toast.error('Couldn’t sell that.');
        await qc.invalidateQueries({ queryKey: ['island', 'me'] });
      } finally {
        setBusy(false);
      }
    },
    [layout, materialized, qc, setBusy, setCarry]
  );

  const buy = useCallback(
    async (item: ItemId) => {
      setBusy(true);
      try {
        const res = await islandApi.buy(item);
        qc.setQueryData(['island', 'me'], res.island);
        setCarry({ kind: 'item', uid: res.uid, item });
        toast.success(`${CATALOG_BY_ID[item].name} bought. Tap a tile to place it.`, { id: 'build-bought' });
      } catch (e) {
        const code = getErrorCode(e);
        toast.error(code === 'NOT_ENOUGH_LEAVES' ? 'Not enough leaves yet. Full trees pay the most.' : code === 'LIMIT_REACHED' ? 'Your island has as many of these as it can hold.' : 'Couldn’t buy that.');
      } finally {
        setBusy(false);
      }
    },
    [qc, setBusy, setCarry]
  );

  /** One more ring of land around the island. */
  const expand = useCallback(async () => {
    setBusy(true);
    try {
      const res = await islandApi.expand();
      qc.setQueryData(['island', 'me'], res);
      toast.success('The island grew a ring of land.', { id: 'build-expand' });
    } catch (e) {
      const code = getErrorCode(e);
      toast.error(code === 'NOT_ENOUGH_LEAVES' ? 'Not enough leaves to expand yet.' : code === 'LIMIT_REACHED' ? 'Your island is as wide as the sky allows.' : 'Couldn’t expand.');
    } finally {
      setBusy(false);
    }
  }, [qc, setBusy]);

  return { canPlace, drop, store, sell, buy, expand };
}
