import { useMemo } from 'react';
import { CATALOG, CATALOG_BY_ID, LEAVES_FULL_TREE, MAX_EXPANSIONS, expandCost, expansionsOf } from '../../../../src/shared/island';
import type { IslandLayout, ItemId, MyIsland } from '../../types';
import Sprite from '../pixel/Sprite';
import { Button, cx } from '../ui';
import { drawNavIcon } from '../../world/icons';
import { itemSprite } from '../../world/world';
import type { Carry } from '../../world/renderer';

const sprites = new Map<ItemId, ReturnType<typeof itemSprite>>();
const spriteOf = (id: ItemId) => {
  let b = sprites.get(id);
  if (!b) sprites.set(id, (b = itemSprite(id)));
  return b;
};
const LEAF = drawNavIcon('leaf');

/** Leaves, with the leaf sprite. */
export function Leaves({ n, size = 'md', className }: { n: number; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap', className)}>
      <Sprite buf={LEAF} scale={size === 'lg' ? 2 : 1} className={size === 'sm' ? '-my-1' : ''} />
      <span className={cx('ff-num text-lime-ink', size === 'lg' ? 'text-[28px]' : size === 'sm' ? 'text-[15px]' : 'text-[18px]')}>{n}</span>
    </span>
  );
}

/** The island at a glance: score and its parts, leaves, likes, and the way into build mode. */
export function IslandCard({ mine, onBuild }: { mine: MyIsland | undefined; onBuild: () => void }) {
  if (!mine) return null;
  const s = mine.score;
  const parts: [string, number][] = [
    ['Trees grown', s.trees],
    ['Species variety', s.variety],
    ['Decorations', s.decor],
    ['Kinds of decor', s.kinds],
  ];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <div className="border-[3px] border-ink bg-cobalt text-paper px-3 py-2.5">
          <div className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-cobalt-pale">Island score</div>
          <div className="ff-num text-[34px] leading-none mt-1 text-lime">{s.total}</div>
          <div className="font-mono text-[11px] mt-1 text-cobalt-pale">♥ {mine.likesThisWeek} like{mine.likesThisWeek === 1 ? '' : 's'} this week</div>
        </div>
        <div className="border-[3px] border-ink bg-paper-2 px-3 py-2.5 min-w-[118px]">
          <div className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-ink-muted">Leaves</div>
          <div className="mt-1">
            <Leaves n={mine.leaves.balance} size="lg" />
          </div>
          <div className="font-mono text-[11px] mt-1 text-ink-muted">{mine.leaves.earned} earned</div>
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px]">
        {parts.map(([label, v]) => (
          <li key={label} className="flex justify-between border-b border-ink/15 py-0.5">
            <span className="text-ink-muted">{label}</span>
            <span className="text-cobalt">+{v}</span>
          </li>
        ))}
      </ul>
      <button onClick={onBuild} className="ff-key w-full justify-center border-[3px] border-ink !h-[54px] text-[19px]">
        <Sprite buf={drawNavIcon('hammer')} scale={2} className="-my-1" />
        Build your island
      </button>
      <p className="text-[12px] text-ink-muted leading-snug">
        Every tree pays leaves: from 1 for a seed to {LEAVES_FULL_TREE} for a full tree, plus one per bloom, and the story pays more. Spend them on landmarks, paths, ponds and
        fences, and move your trees where you like. Friends can visit and like your island.
      </p>
    </div>
  );
}

/** Build mode's side panel: the shop and what you have in storage. */
export function BuildPanel({
  mine,
  layout,
  busy,
  onBuy,
  onPlace,
  onExpand,
  onDone,
}: {
  mine: MyIsland | undefined;
  layout: IslandLayout | null;
  busy: boolean;
  onBuy: (id: ItemId) => void;
  onPlace: (c: Carry) => void;
  onExpand: () => void;
  onDone: () => void;
}) {
  const owned = useMemo(() => {
    const m = new Map<ItemId, number>();
    for (const it of layout?.items ?? []) m.set(it.item, (m.get(it.item) ?? 0) + 1);
    return m;
  }, [layout]);
  const stored = (layout?.items ?? []).filter(it => !it.at);
  const balance = mine?.leaves.balance ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Leaves n={balance} size="lg" />
        <Button size="sm" onClick={onDone}>
          Done
        </Button>
      </div>
      <p className="text-[12px] text-ink-muted leading-snug">Drag a tree or anything you placed to move it. Buy something below and tap a tile to set it down.</p>

      <ExpandCard level={layout ? expansionsOf(layout) : 0} balance={balance} busy={busy} onExpand={onExpand} />

      {stored.length > 0 && (
        <section>
          <div className="ff-label mb-2">In storage</div>
          <div className="flex flex-wrap gap-2">
            {stored.map(it => (
              <button
                key={it.uid}
                onClick={() => onPlace({ kind: 'item', uid: it.uid, item: it.item })}
                className="ff-key border-[3px] border-ink !h-auto !px-2 !py-1.5 flex-col !gap-1"
                title={`Place ${CATALOG_BY_ID[it.item].name}`}
              >
                <span className="h-[40px] flex items-end">
                  <Sprite buf={spriteOf(it.item)} scale={1} />
                </span>
                <span className="font-mono text-[11px]">Place</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="ff-label mb-2">Shop</div>
        <ul className="grid grid-cols-2 gap-2">
          {CATALOG.filter(c => !c.keepsake).map(c => {
            const have = owned.get(c.id) ?? 0;
            const full = have >= c.max;
            const short = balance < c.cost;
            return (
              <li key={c.id}>
                <button
                  disabled={busy || full || short}
                  onClick={() => onBuy(c.id)}
                  className={cx(
                    'w-full h-full text-left border-[3px] border-ink p-2 flex flex-col gap-1 transition-transform',
                    full || short ? 'bg-paper-2 opacity-70' : 'bg-white/70 hover:-translate-y-px hover:bg-lime-light'
                  )}
                  title={c.blurb}
                >
                  <span className="h-[64px] w-full flex items-end justify-center pb-1 ff-grid border-2 border-ink/20">
                    <Sprite buf={spriteOf(c.id)} scale={spriteOf(c.id).h <= 22 ? 2 : 1} />
                  </span>
                  <span className="text-[15px] leading-tight">{c.name}</span>
                  <span className="flex items-center justify-between">
                    <Leaves n={c.cost} size="sm" />
                    <span className="font-mono text-[11px] text-ink-muted">
                      {have}/{c.max}
                      {c.landmark && ' · landmark'}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

/**
 * The one way to make the island bigger: a ring of land for leaves. (It also
 * grows by itself as more trees are grown, so they always fit.)
 */
function ExpandCard({ level, balance, busy, onExpand }: { level: number; balance: number; busy: boolean; onExpand: () => void }) {
  const maxed = level >= MAX_EXPANSIONS;
  const cost = expandCost(level);
  return (
    <section className="border-[3px] border-ink bg-cobalt text-paper p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[17px] leading-none">Expand island</div>
          <div className="font-mono text-[11px] text-cobalt-pale mt-1.5">
            {maxed ? 'As wide as the sky allows' : `+1 ring of land · ${level}/${MAX_EXPANSIONS} bought`}
          </div>
        </div>
        <button
          onClick={onExpand}
          disabled={busy || maxed || balance < cost}
          className={cx('ff-key border-[3px] border-ink !h-11 shrink-0', (maxed || balance < cost) && 'opacity-60')}
        >
          {maxed ? 'Max' : <Leaves n={cost} size="sm" />}
        </button>
      </div>
      <div className="flex gap-1 mt-2" aria-hidden>
        {Array.from({ length: MAX_EXPANSIONS }, (_, k) => (
          <span key={k} className={cx('h-2 flex-1 border border-ink', k < level ? 'bg-lime' : 'bg-cobalt-deep')} />
        ))}
      </div>
    </section>
  );
}

/** While something is in hand: what it is, and put away / sell / cancel. */
export function CarryBar({ carry, onStore, onSell, onCancel, busy }: { carry: Carry; onStore: () => void; onSell: (uid: string) => void; onCancel: () => void; busy: boolean }) {
  const item = carry.kind === 'item' ? CATALOG_BY_ID[carry.item] : null;
  return (
    <div className="ff-panel !shadow-hard-lg flex items-center gap-3 px-3 py-2 pointer-events-auto">
      {item ? <Sprite buf={spriteOf(item.id)} scale={1} /> : <Sprite buf={drawNavIcon('forest')} scale={2} />}
      <div className="min-w-0">
        <div className="text-[17px] leading-none">{item ? item.name : 'Moving a tree'}</div>
        <div className="font-mono text-[11px] text-ink-muted mt-1">Tap a green tile to set it down</div>
      </div>
      <div className="flex items-center gap-2 ml-2">
        {item && (
          <>
            <Button size="sm" variant="secondary" onClick={onStore} disabled={busy}>
              Store
            </Button>
            {!item.keepsake && (
              <Button size="sm" variant="secondary" onClick={() => onSell(carry.kind === 'item' ? carry.uid : '')} disabled={busy}>
                Sell <Leaves n={Math.floor(item.cost / 2)} size="sm" />
              </Button>
            )}
          </>
        )}
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
