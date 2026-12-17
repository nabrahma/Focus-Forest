/**
 * The other islands of Amagi, drifting around yours.
 *
 * The story says yours is the last one alive, so the sky keeps to it: every
 * other island is dead grey stone, cracked, its trees bare, half sunk in
 * cloud. Only the story wakes one, and only when a chapter says so: grass on
 * the first in Grandma's journal (chapter 2), the light that answers yours
 * (7), "the islands are rising" (8), the Lamplighters' lights (12), the
 * islands holding the fog wall (18), the bridge to the Stillpoint (22), and
 * at the Stillpoint (23, a year in) every last one.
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
  /**
   * How it wakes, chapter by chapter: [chapter number read, how awake (0…1)].
   * None: it stays dead for now.
   */
  wake?: [number, number][];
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
 * screen. Chapters: 2 Grandma's journal, 4 Sora's reflection, 5 the gate in
 * the clouds, 6 what the Quiet took, 7 someone answers, 8 a paper crane,
 * 9 toward the next island; Book II 10–16, Book III 17–23 (see story.ts).
 */
/** The horizon specks, waking through Books II and III; all of them by the Stillpoint. */
const SPECKS: [number, number][][] = [
  [[8, 0.5], [9, 1]],
  [[12, 0.5], [20, 1]],
  [[14, 0.5], [21, 1]],
  [[9, 0.5], [18, 1]],
  [[16, 0.5], [22, 1]],
  [[18, 0.5], [22, 1]],
  [[19, 0.5], [23, 1]],
  [[20, 0.5], [23, 1]],
  [[22, 0.5], [23, 1]],
  [[23, 1]],
];

export const ISLETS: IsletSpec[] = [
  // a cabin like Mio's: when Sora's cranes come drier, someone is home there
  { id: 'keeper', tier: 'near', wake: [[9, 0.375], [13, 0.75], [17, 1]], r: 4, seed: 41, trees: wood(10, 5), props: [['cabin', 0, 0], ['sign', 2, 1]] },
  { id: 'pool', tier: 'near', wake: [[8, 0.25], [13, 0.5], [17, 0.75], [20, 1]], r: 3.5, seed: 79, trees: ['palm', 'oak', 'palm', 'palm', 'birch', 'palm', 'oak', 'palm'], pond: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  // the well over a drowned library: Grandma's last pages come from below it
  { id: 'old', tier: 'near', wake: [[15, 0.375], [19, 0.75], [22, 1]], r: 4.3, seed: 131, trees: wood(11), props: [['well', 0, 0]] },
  // "That grey island… is that grass?"
  { id: 'first', tier: 'mid', wake: [[2, 0.25], [4, 0.5], [6, 0.75], [8, 1]], r: 1.6, seed: 11, trees: ['oak', 'pine', 'oak'] },
  // "Far off in the clouds, very faint, another light blinks back."
  { id: 'lamp', tier: 'mid', wake: [[7, 0.375], [8, 0.625], [9, 1]], r: 1.9, seed: 23, trees: ['birch', 'oak', 'pine', 'birch'], props: [['lantern', 0, 0]], signal: true },
  // "when the wind blows through the drawing, I swear I hear voices"
  { id: 'gate', tier: 'mid', wake: [[5, 0.125], [9, 0.5], [15, 1]], r: 1.5, seed: 53, trees: ['maple', 'maple', 'birch'], props: [['gate', 0, 0]] },
  { id: 'crumb-a', tier: 'mid', wake: [[10, 0.5], [16, 1]], r: 0.5, seed: 61, trees: ['oak'] },
  { id: 'crumb-b', tier: 'mid', wake: [[14, 0.5], [20, 1]], r: 0.9, seed: 83, trees: ['pine', 'birch'] },
  // "the islands are rising again"
  { id: 'pines', tier: 'far', wake: [[8, 0.5], [9, 1]], r: 2.2, seed: 37, trees: ['pine', 'pine', 'pine', 'pine', 'pine'] },
  // Lamplighters: "three more lights blink on" (chapter 12)
  { id: 'ridge', tier: 'far', wake: [[12, 0.5], [18, 1]], r: 3, seed: 97, trees: wood(7, 2), props: [['lantern', 0, 0]], signal: true },
  { id: 'shelf', tier: 'far', wake: [[16, 0.5], [19, 1]], r: 2, seed: 103, trees: wood(4, 4), props: [['lantern', 0, 0]], signal: true },
  // the last to wake: it rises when the Heartwood does
  { id: 'crown', tier: 'far', wake: [[18, 0.25], [21, 0.5], [22, 0.75], [23, 1]], r: 2.7, seed: 113, trees: wood(6, 1) },
  ...([2.4, 3.4, 1.8, 3, 2.2, 3.6, 2, 2.8, 3.2, 2.4] as const).map(
    (r, k): IsletSpec => ({
      id: `speck-${k}`, tier: 'speck', r, seed: 211 + k * 17, trees: wood(3 + (k % 4), k),
      wake: SPECKS[k],
    })
  ),
];

/** Each island's name, and what became of it (shown in the Story tab once it wakes). */
export const ISLET_LORE: Record<string, [string, string]> = {
  keeper: ['Hearth Isle', 'A cabin like Mio’s. Someone has been keeping the stove lit.'],
  pool: ['Stillwater', 'Its pond reflected the sky so well that birds flew into it.'],
  old: ['The Old Library', 'A well over a drowned library. Grandma’s last pages came up from below.'],
  first: ['Sprigg', 'The first to answer. Grass came back here before anywhere else.'],
  lamp: ['Teru’s Light', 'Old Teru’s island. The lantern never once went out.'],
  gate: ['Gatefold', 'A sky gate that hums when the wind is right.'],
  'crumb-a': ['Pebble', 'Barely an island. One tree, very proud.'],
  'crumb-b': ['Breadcrumb', 'A stepping stone the Driftfolk use to find their way.'],
  pines: ['Needlecrest', 'Pines only. It smells like winter all year.'],
  ridge: ['Lampridge', 'One of the Lamplighters’ islands. Three lights, never out of step.'],
  shelf: ['Shelfstone', 'Flat as a table. The Lamplighters met here.'],
  crown: ['The Crown', 'The last to rise. It woke when the Heartwood did.'],
  ...Object.fromEntries(
    ['Far Ember', 'Little Rook', 'Gull’s Rest', 'Thimble', 'Westwhistle', 'Moth', 'Cinder Shoal', 'Faraway', 'Driftwood', 'Horizon'].map((n, k) => [
      `speck-${k}`,
      [n, 'Too far to see clearly. A light there, when the air is still.'],
    ])
  ),
};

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

/**
 * How awake an islet is once `read` chapters have been read (the prologue is
 * the first): 0 dead … 1 whole.
 */
export function lifeOf(s: IsletSpec, read: number) {
  let life = 0;
  for (const [n, l] of s.wake ?? []) if (read > n) life = Math.max(life, l);
  return life;
}

/** Whether reading chapter `n` wakes any island a little more. */
export const chapterWakes = (n: number) => ISLETS.some(s => s.wake?.some(w => w[0] === n));

/** Dead, grass is ash-grey stone and the cliffs lose the light. */
const ASLEEP: Partial<Record<number, number>> = { [C.LIMEL]: C.PAPER2, [C.LIME]: C.PAPER3, [C.LIMED]: C.PAPER3, [C.TEAL]: C.COBD };
const DIM: Partial<Record<number, number>> = { [C.PAPER]: C.PAPER3, [C.PAPER2]: C.COBD, [C.PAPER3]: C.COBDD, [C.COBL]: C.COBD, [C.COB]: C.COBDD };
/** What stands on a dead island goes grey too: no lit windows, no white stone. */
const DEAD_THING: Partial<Record<number, number>> = {
  [C.WHITE]: C.PAPER2, [C.PAPER]: C.PAPER2, [C.PAPER2]: C.PAPER3, [C.LIMEL]: C.PAPER2, [C.LIME]: C.PAPER3, [C.LIMED]: C.PAPER3, [C.TEAL]: C.COBD, [C.COBL]: C.COBD,
};
function deaden(b: Buf) {
  const out = b.clone();
  for (let k = 0; k < out.px.length; k++) out.px[k] = DEAD_THING[out.px[k]] ?? out.px[k];
  return out;
}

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

/** Draw an islet at a given life (0 dead … 1 whole). */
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
  // grass creeps back from the middle outwards, in ragged patches; the rock
  // stays dark until the island is half awake
  const cover = life * 1.25;
  const bare = new Uint8Array(g.buf.w * g.buf.h);
  for (let y = 0; y < g.buf.h; y++)
    for (let x = 0; x < g.buf.w; x++) {
      const c = g.buf.get(x, y);
      const wx = x + g.ox;
      const wy = y + g.oy - 8;
      const far = Math.hypot(wx / 16, wy / 8) / (s.r * 1.5 + 1);
      const patch = hash2(wx >> 2, wy >> 1, s.seed) * 0.35 + far * 0.75;
      const dead = ASLEEP[c];
      if (dead !== undefined) {
        if (patch < cover) continue;
        g.buf.set(x, y, dead);
        bare[y * g.buf.w + x] = 1;
      } else if (life < 0.5 && DIM[c] !== undefined) g.buf.set(x, y, DIM[c]!);
    }
  // dead stone splits: short cracks wander across what is still bare
  for (let n = 0, made = 0; n < 60 && made < s.r * 2.5; n++) {
    let x = Math.floor(hash2(n, 1, s.seed + 9) * g.buf.w);
    let y = Math.floor(hash2(n, 2, s.seed + 9) * g.buf.h);
    if (!bare[y * g.buf.w + x]) continue;
    made++;
    const dx = hash2(n, 3, s.seed + 9) < 0.5 ? -1 : 1;
    const len = 4 + Math.floor(hash2(n, 4, s.seed + 9) * 8);
    for (let k = 0; k < len; k++) {
      if (x < 0 || x >= g.buf.w || !bare[y * g.buf.w + x]) break;
      g.buf.set(x, y, C.COBD);
      // along the iso grid, two across for one down, with a kink now and then
      x += dx;
      if (k % 2 === 1) y += hash2(n, k, s.seed + 10) < 0.8 ? 1 : -1;
    }
  }

  const items = drawables(world).map(d => {
    const sp = d.kind === 'tree' ? plotSprite(d.plot!) : life < 0.5 ? deaden(propSprite(d.prop!)) : propSprite(d.prop!);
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
