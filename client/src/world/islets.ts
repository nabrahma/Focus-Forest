/**
 * The other islands of Amagi, drifting around yours.
 *
 * They never vanished: when their forests went unattended they fell asleep,
 * went grey and sank into the cloud. Every day you grow pulls on their roots
 * too. One by one they wake: grass creeps back over the stone, the bare trees
 * leaf out, and the island lifts clear of its cloud. So the sky around your
 * island is the long view of your progress, and it is never empty.
 *
 * Scenery only: nothing here can be tapped. Each islet is a small World painted
 * by the same code as yours, so stone, grass and light always match.
 */
import { Buf, C, type Species, hash2 } from './art.ts';
import { type Plot, type Prop, type PropKind, type TileKind, type World, drawables, paintGround, plotSprite, propSprite } from './world.ts';

/**
 * Four distances. Size, air and speed all change together, which is what the
 * eye reads as depth: near ones are big, crisp and run off the screen; specks
 * are a few pixels of haze on the horizon that hardly move.
 */
export type Tier = 'near' | 'mid' | 'far' | 'speck';
export const TIERS: Record<Tier, {
  /** How much sky hangs in front (0 none … 1 all). */
  haze: number;
  /** Art pixels folded into one: distant things are smaller, on the same pixel grid. */
  shrink: number;
  /** Share of a camera move it ignores. */
  lag: number;
  /** Shift as the pointer crosses the screen, in CSS px. */
  sway: number;
}> = {
  near: { haze: 0.08, shrink: 1, lag: 0.08, sway: 16 },
  mid: { haze: 0.24, shrink: 1, lag: 0.3, sway: 8 },
  far: { haze: 0.5, shrink: 2, lag: 0.6, sway: 3.5 },
  speck: { haze: 0.68, shrink: 3, lag: 0.82, sway: 1.2 },
};

export interface IsletSpec {
  id: string;
  tier: Tier;
  /** Days grown when it starts to wake, and how many more until it is whole. */
  wakes: number;
  over: number;
  /** Radius in tiles. */
  r: number;
  seed: number;
  trees: Species[];
  props?: [PropKind, number, number][];
  pond?: [number, number][];
  /** A lantern answers yours from here once it wakes (chapter 7). */
  signal?: boolean;
}

const WOOD: Species[] = ['oak', 'pine', 'oak', 'birch', 'pine', 'maple', 'oak', 'birch', 'pine', 'oak', 'maple'];
const wood = (n: number, from = 0) => Array.from({ length: n }, (_, k) => WOOD[(k + from) % WOOD.length]);

/**
 * Placed in this order, so what matters most finds room first on a small
 * screen. The waking days line up with the story (the journal at 3, the
 * answering light at 20, "the islands are rising" at 30).
 */
export const ISLETS: IsletSpec[] = [
  { id: 'keeper', tier: 'near', wakes: 28, over: 25, r: 4, seed: 41, trees: wood(10, 5), props: [['cabin', 0, 0], ['sign', 2, 1]] },
  { id: 'pool', tier: 'near', wakes: 38, over: 30, r: 3.5, seed: 79, trees: ['palm', 'oak', 'palm', 'palm', 'birch', 'palm', 'oak', 'palm'], pond: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { id: 'old', tier: 'near', wakes: 70, over: 40, r: 4.3, seed: 131, trees: wood(11), props: [['well', 0, 0]] },
  { id: 'first', tier: 'mid', wakes: 2, over: 10, r: 1.6, seed: 11, trees: ['oak', 'pine', 'oak'] },
  { id: 'lamp', tier: 'mid', wakes: 18, over: 12, r: 1.9, seed: 23, trees: ['birch', 'oak', 'pine', 'birch'], props: [['lantern', 0, 0]], signal: true },
  { id: 'gate', tier: 'mid', wakes: 11, over: 16, r: 1.5, seed: 53, trees: ['maple', 'maple', 'birch'], props: [['gate', 0, 0]] },
  { id: 'crumb-a', tier: 'mid', wakes: 24, over: 10, r: 0.5, seed: 61, trees: ['oak'] },
  { id: 'crumb-b', tier: 'mid', wakes: 45, over: 12, r: 0.9, seed: 83, trees: ['pine', 'birch'] },
  { id: 'pines', tier: 'far', wakes: 6, over: 14, r: 2.2, seed: 37, trees: ['pine', 'pine', 'pine', 'pine', 'pine'] },
  { id: 'ridge', tier: 'far', wakes: 33, over: 20, r: 3, seed: 97, trees: wood(7, 2) },
  { id: 'shelf', tier: 'far', wakes: 55, over: 25, r: 2, seed: 103, trees: wood(4, 4) },
  { id: 'crown', tier: 'far', wakes: 90, over: 30, r: 2.7, seed: 113, trees: wood(6, 1) },
  ...([[15, 2.4], [26, 3.4], [42, 1.8], [64, 3], [85, 2.2], [120, 3.6], [160, 2], [210, 2.8], [280, 3.2], [364, 2.4]] as const).map(
    ([wakes, r], k): IsletSpec => ({ id: `speck-${k}`, tier: 'speck', wakes, over: 20, r, seed: 211 + k * 17, trees: wood(3 + (k % 4), k) })
  ),
];

/** Fold every k×k block of pixels into one: the commonest colour, ink last. */
function shrink(b: Buf, k: number): Buf {
  if (k === 1) return b;
  const out = new Buf(Math.ceil(b.w / k), Math.ceil(b.h / k));
  for (let y = 0; y < out.h; y++)
    for (let x = 0; x < out.w; x++) {
      const n = new Map<number, number>();
      let filled = 0;
      for (let v = 0; v < k; v++)
        for (let u = 0; u < k; u++) {
          const c = b.get(x * k + u, y * k + v);
          if (!c) continue;
          filled++;
          n.set(c, (n.get(c) ?? 0) + (c === C.INK ? 0.4 : 1));
        }
      if (filled * 2 < k * k) continue;
      out.set(x, y, [...n].reduce((a, e) => (e[1] > a[1] ? e : a))[0]);
    }
  return out;
}

/** Steps an islet wakes in; each is drawn once and cached. */
export const LIFE_STEPS = 8;

/** How awake an islet is after `days` grown days: 0 asleep … 1 whole, in steps. */
export function lifeOf(s: IsletSpec, days: number) {
  if (days <= s.wakes) return 0;
  return Math.min(1, Math.max(1, Math.round(((days - s.wakes) / s.over) * LIFE_STEPS)) / LIFE_STEPS);
}

/** Days until the next islet stirs, or null when all of them have. */
export function daysToNextWake(days: number): number | null {
  const next = ISLETS.filter(s => s.wakes >= days).sort((a, b) => a.wakes - b.wakes)[0];
  return next ? next.wakes + 1 - days : null;
}

/** Asleep, grass is bare stone and the cliffs lose the light. */
const ASLEEP: Partial<Record<number, number>> = { [C.LIMEL]: C.PAPER2, [C.LIME]: C.PAPER2, [C.LIMED]: C.PAPER3, [C.TEAL]: C.PAPER3 };
const DIM: Partial<Record<number, number>> = { [C.PAPER]: C.PAPER3, [C.PAPER2]: C.COBD, [C.PAPER3]: C.COBDD, [C.COBL]: C.COBD, [C.COB]: C.COBDD };

export interface IsletArt {
  buf: Buf;
  /** The middle of its ground, from the left: it stays put as trees come and go. */
  ax: number;
  /** Where the lantern's light is, if it has one. */
  lamp: { x: number; y: number } | null;
}

/**
 * How much sky an islet takes once whole, without drawing it (drawing one is
 * tens of milliseconds, so the sky is laid out first and painted in later).
 */
export function isletSize(s: IsletSpec) {
  const k = TIERS[s.tier].shrink;
  return { w: Math.round((48 * s.r + 18) / k), h: Math.round((39 * s.r + 50) / k) };
}

const memo = new Map<string, IsletArt>();
/** An islet's art if it has been drawn already (shared by every view). */
export const isletReady = (s: IsletSpec, life: number) => memo.get(`${s.id}:${life}`) ?? null;
/** Draw an islet and keep it. */
export function paintIslet(s: IsletSpec, life: number): IsletArt {
  const key = `${s.id}:${life}`;
  let a = memo.get(key);
  if (!a) memo.set(key, (a = drawIslet(s, life)));
  return a;
}

/** Draw an islet at a given life (0 asleep … 1 whole). */
export function drawIslet(s: IsletSpec, life: number): IsletArt {
  const tiles = new Map<string, TileKind>();
  const R = Math.ceil(s.r) + 1;
  const all: [number, number][] = [];
  for (let i = -R; i <= R; i++)
    for (let j = -R; j <= R; j++)
      if (Math.hypot(i, j) <= s.r + (hash2(i, j, s.seed) - 0.5) * 0.9 || (!i && !j)) {
        tiles.set(`${i},${j}`, 'grass');
        all.push([i, j]);
      }
  for (const [i, j] of s.pond ?? []) if (tiles.has(`${i},${j}`)) tiles.set(`${i},${j}`, 'water');

  // trees take the tiles furthest from the middle, so whatever stands there shows
  const taken = new Set([...(s.props ?? []).map(p => `${p[1]},${p[2]}`), ...(s.pond ?? []).map(p => `${p[0]},${p[1]}`)]);
  // nothing tall right in front of the centrepiece
  if (s.props) for (const k of ['1,0', '0,1', '1,1']) taken.add(k);
  const spots = all
    .filter(([i, j]) => !taken.has(`${i},${j}`))
    .sort((a, b) => hash2(a[0], a[1], s.seed + 5) - hash2(b[0], b[1], s.seed + 5));
  const plots: Plot[] = s.trees.slice(0, spots.length).map((species, k) => {
    // each tree has its own moment
    const at = 0.1 + (0.6 * k) / s.trees.length;
    const awake = life > at;
    const growth = awake ? Math.min(4, 1 + ((life - at) / 0.35) * 3) : 2;
    return {
      i: spots[k][0], j: spots[k][1], date: `${s.id}-${k}`, species, withered: !awake, today: false, seed: s.seed * 7 + k, n: k,
      stage: Math.floor(growth), growth: awake ? growth : undefined, glow: life === 1 && k === 0 ? 3 : 0,
      dx: Math.round((hash2(k, 1, s.seed) - 0.5) * 6), dy: 0,
    };
  });
  const props: Prop[] = (s.props ?? []).map(([kind, i, j]) => ({ kind, i, j, seed: 1, dx: 0, dy: 0 }));
  spots.slice(plots.length).forEach(([i, j], k) => {
    const soft: PropKind[] = ['flowers', 'tuft', 'bush'];
    const green = life > 0.4 + (k % 4) * 0.12;
    if (green || k % 3 === 0) props.push({ kind: green ? soft[k % 3] : 'rock', i, j, seed: s.seed + k, dx: (k % 5) - 2, dy: 0 });
  });

  const world: World = { id: 'islet', plots, props, tiles, bounds: { x0: 0, y0: 0, x1: 0, y1: 0 }, seed: s.seed, hang: 8 + s.r * 9 };
  const g = paintGround(world);
  // grass creeps back from the middle outwards, in ragged patches
  const cover = life * 1.25;
  for (let y = 0; y < g.buf.h; y++)
    for (let x = 0; x < g.buf.w; x++) {
      const c = g.buf.get(x, y);
      const wx = x + g.ox;
      const wy = y + g.oy - 8;
      const far = Math.hypot(wx / 16, wy / 8) / (s.r * 1.5 + 1);
      const patch = hash2(wx >> 2, wy >> 1, s.seed) * 0.35 + far * 0.75;
      if (patch < cover) continue;
      const grey = ASLEEP[c] ?? (life === 0 ? DIM[c] : undefined);
      if (grey !== undefined) g.buf.set(x, y, grey);
    }

  const items = drawables(world).map(d => {
    const sp = d.kind === 'tree' ? plotSprite(d.plot!) : propSprite(d.prop!);
    return { sp, d, x: d.x - sp.ax - g.ox, y: d.y - sp.ay - g.oy };
  });
  // flatten, cropped to what is really drawn
  const up = Math.max(0, -Math.min(0, ...items.map(i => i.y)));
  const left = Math.max(0, -Math.min(0, ...items.map(i => i.x)));
  const full = new Buf(Math.max(g.buf.w, ...items.map(i => i.x + i.sp.w)) + left, g.buf.h + up);
  full.blit(g.buf, left, up);
  for (const it of items) full.blit(it.sp, it.x + left, it.y + up);
  let x0 = full.w, y0 = full.h, x1 = 0, y1 = 0;
  for (let y = 0; y < full.h; y++)
    for (let x = 0; x < full.w; x++)
      if (full.px[y * full.w + x]) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const crop = new Buf(x1 - x0 + 1, y1 - y0 + 1);
  crop.blit(full, -x0, -y0);
  const k = TIERS[s.tier].shrink;
  const lit = items.find(i => i.d.prop?.kind === 'lantern');
  return {
    buf: shrink(crop, k),
    ax: Math.round((left - g.ox - x0) / k),
    lamp: lit ? { x: Math.round((lit.d.x - g.ox + left - x0) / k), y: Math.round((lit.d.y - g.oy + up - y0 - 15) / k) } : null,
  };
}

/** The bank of cloud an islet rests in: long, low and lumpy, lit like the others. */
export function drawBank(w: number, seed: number, small = 1): Buf {
  const h = Math.ceil(26 / small) + (w > 150 ? 8 : 0);
  const b = new Buf(w, h);
  const base = h - 2;
  const puffs: { x: number; y: number; r: number }[] = [];
  for (let x = 5 / small, k = 0; x < w - 4 / small; k++) {
    const t = x / w;
    const r = Math.min((4 + (w > 150 ? 11 : 7) * Math.sin(t * Math.PI) * (0.45 + hash2(k, 4, seed) * 0.75)) / small, x + 1, w - x);
    puffs.push({ x, y: base - r * 0.55, r });
    x += Math.max(4 / small, r * (0.75 + hash2(k, 5, seed) * 0.5));
  }
  for (let y = 0; y < base; y++)
    for (let x = 0; x < w; x++) {
      let best = -Infinity;
      for (const p of puffs) {
        const dx = (x + 0.5 - p.x) / p.r;
        const dy = (y + 0.5 - p.y) / p.r;
        const d = dx * dx + dy * dy;
        if (d <= 1) best = Math.max(best, -0.5 * dx - 0.75 * dy + 0.4 * Math.sqrt(1 - d));
      }
      if (best === -Infinity) continue;
      b.set(x, y, base - y < 3 || best < 0 ? C.PAPER2 : best > 0.72 ? C.WHITE : C.PAPER);
    }
  for (let x = 0; x < w; x++) if (b.get(x, base - 1)) b.set(x, base, C.PAPER3);
  return b;
}
