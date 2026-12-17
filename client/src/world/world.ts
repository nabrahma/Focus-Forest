/**
 * The island — a persistent isometric world built from the user's days.
 *
 * Every day with a tree record gets a plot. Plots fill outward from the cabin
 * in the order the days happened, so the island literally grows as you keep
 * showing up: day 1 sits by the door, last month is out on the coast. The
 * layout is a pure function of the data, so the same history always draws
 * the same island, on any device.
 *
 * Coordinates: tile (i, j) has its top vertex at world pixel
 * ((i − j)·16, (i + j)·8); a tile's top face is a 32×16 diamond.
 */
import {
  Buf, C, SHADE, SPECIES, type Species, bayer, drawBush, drawFlowers, drawMushroom,
  drawRock, drawTree, drawTuft, hash2, hashStr, mulberry32, outline,
} from './art.ts';
import { drawBench, drawCabin, drawChair, drawCrane, drawFence, drawFlag, drawGate, drawLantern, drawMailbox, drawSapling, drawSign, drawWell } from './landmarks.ts';
import { type IslandLayout, type ItemId, derivedSpecies, expansionsOf, starterItems } from '../../../src/shared/island.ts';

export const TILE_W = 32;
export const TILE_H = 16;
const SIDE = 12; // island wall height

export interface DayInput {
  date: string;
  stage: number;
  glow: number;
  sessions: number;
  bare: boolean;
  /** Species the user planted; null/unknown falls back to one derived from the date. */
  species?: string | null;
  /** Continuous growth 0–4 (today's tree), so it looks as it did in the grove. */
  growth?: number;
}

export interface Plot {
  i: number;
  j: number;
  date: string;
  stage: number;
  glow: number;
  species: Species;
  withered: boolean;
  today: boolean;
  seed: number;
  /** Day number since the first plot (1-based). */
  n: number;
  /** Small natural offset inside the tile (world px), so rows don't look ruled. */
  dx: number;
  dy: number;
  /** Continuous growth 0–4 for drawing (defaults to stage). */
  growth?: number;
  /** A day off: moss and wildflowers instead of a tree (never a dead one). */
  fallow?: boolean;
}

export type PropKind =
  | 'cabin' | 'lantern' | 'gate' | 'bench' | 'sign' | 'well' | 'fence' | 'rock' | 'flowers' | 'tuft' | 'mushroom' | 'bush'
  | 'chair' | 'crane' | 'mailbox' | 'flag' | 'sapling';

export interface Prop {
  kind: PropKind;
  i: number;
  j: number;
  seed: number;
  dx: number;
  dy: number;
  /** Set on things the player placed (bought items); natural decoration has none. */
  uid?: string;
  item?: ItemId;
}

export type TileKind = 'grass' | 'sand' | 'path' | 'water';

export interface World {
  /** Which kind of scene this is; the renderer only compares growth within one. */
  id?: 'island' | 'diorama' | 'grove' | 'islet';
  plots: Plot[];
  props: Prop[];
  tiles: Map<string, TileKind>;
  /** World-pixel box of everything that is drawn (ground + tallest trees). */
  bounds: { x0: number; y0: number; x1: number; y1: number };
  seed: number;
  /** Extra rock hanging under the middle, for small islands (px). */
  hang?: number;
  /** Chapters of the story read: which of the dead islands around have woken (see islets). */
  sky?: number;
}

export interface Progress {
  grownDays: number;
  bestStreak: number;
}

// ── Placed items ─────────────────────────────────────────────────────────────
/** The prop each bought item is drawn as; tile items (paths, water) repaint the ground instead. */
export const ITEM_PROP: Record<ItemId, PropKind | null> = {
  sign: 'sign',
  lantern: 'lantern',
  bench: 'bench',
  gate: 'gate',
  well: 'well',
  fence: 'fence',
  flowers: 'flowers',
  bush: 'bush',
  rock: 'rock',
  path: null,
  pond: null,
  chair: 'chair',
  crane: 'crane',
  mailbox: 'mailbox',
  flag: 'flag',
  sapling: 'sapling',
};

/** Kept clear so the cabin is always visible (no trees, no building). */
export const CABIN_CLEAR: [number, number][] = [[0, 0], [1, 0]];
/** Kept free of trees by default, so the cabin's front stays open. */
const LAWN: [number, number][] = [[1, 0], [1, 1], [-1, 1], [2, 1]];

/** The layout an island has before its owner ever builds: the starter kit. */
export const defaultLayout = (p: Progress): IslandLayout => ({ v: 1, trees: {}, items: starterItems(p.grownDays, p.bestStreak) });

const key = (i: number, j: number) => `${i},${j}`;

// ── Species you can plant, unlocked by showing up ───────────────────────────
export interface SpeciesInfo {
  id: Species;
  name: string;
  need: { grownDays?: number; bestStreak?: number };
  unlock: string;
}

export const SPECIES_INFO: SpeciesInfo[] = [
  { id: 'oak', name: 'Oak', need: {}, unlock: 'Always available' },
  { id: 'pine', name: 'Pine', need: {}, unlock: 'Always available' },
  { id: 'birch', name: 'Birch', need: { grownDays: 3 }, unlock: 'Grow 3 days to unlock' },
  { id: 'maple', name: 'Maple', need: { grownDays: 10 }, unlock: 'Grow 10 days to unlock' },
  { id: 'palm', name: 'Palm', need: { bestStreak: 7 }, unlock: 'Reach a 7-day streak to unlock' },
];

export function speciesUnlocked(s: SpeciesInfo, p: Progress) {
  return (s.need.grownDays ?? 0) <= p.grownDays && (s.need.bestStreak ?? 0) <= p.bestStreak;
}

function validSpecies(s: string | null | undefined): Species | null {
  return s && (SPECIES as string[]).includes(s) ? (s as Species) : null;
}

/** The species a day's tree is drawn as: what was planted, else derived from the date. */
export function speciesOf(day: { date: string; species?: string | null }, seed: number): Species {
  return validSpecies(day.species) ?? speciesFor(day.date, seed);
}

/** Shared with the API (src/shared/island.ts), so its island score sees the same species. */
export function speciesFor(date: string, seed: number): Species {
  return derivedSpecies(date, seed);
}

/**
 * Build the island from the day records and the owner's layout (where they
 * placed items and moved trees; see src/shared/island.ts). `days` may be in
 * any order. Trees the layout doesn't place take the next free spot on the
 * lattice, nearest the cabin first.
 */
export function buildWorld(days: DayInput[], today: string, progress: Progress, seedStr: string, layout: IslandLayout = defaultLayout(progress)): World {
  const seed = hashStr(seedStr || 'focusforest');
  const sorted = [...days].filter(d => d.date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!sorted.some(d => d.date === today)) sorted.push({ date: today, stage: 0, glow: 0, sessions: 0, bare: false });

  // Tiles nothing else may take: the cabin, everything placed, moved trees.
  const placed = layout.items.filter(it => it.at);
  const occupied = new Set<string>(CABIN_CLEAR.map(([i, j]) => key(i, j)));
  for (const it of placed) occupied.add(key(it.at![0], it.at![1]));
  for (const t of Object.values(layout.trees)) occupied.add(key(t[0], t[1]));
  const reserved = new Set<string>([...occupied, ...LAWN.map(([i, j]) => key(i, j))]);

  // Candidate plots, nearest the cabin first, swept by angle from the front.
  const cands: { i: number; j: number; d: number; a: number }[] = [];
  const R = Math.ceil(Math.sqrt(sorted.length + reserved.size) * 0.75) + 4;
  // Plots sit on a hex-like lattice — one tile in three, rows 24px apart and
  // trees 32px apart — so every tree has room to be seen, and the tiles in
  // between hold grass, flowers and paths.
  for (let i = -R * 2; i <= R * 2; i++)
    for (let j = -R * 2; j <= R * 2; j++) {
      if (reserved.has(key(i, j))) continue;
      if ((((i + j) % 3) + 3) % 3 !== 0) continue;
      if (Math.hypot(i, j) > R * 1.8) continue;
      const d = Math.hypot(i, j);
      // a little noise so rings don't read as perfect circles
      cands.push({ i, j, d: d + (hash2(i, j, seed) - 0.5) * 0.6, a: (Math.atan2(i - j, i + j) + Math.PI * 2.25) % (Math.PI * 2) });
    }
  cands.sort((p, q) => p.d - q.d || p.a - q.a);

  let next = 0;
  const plots: Plot[] = sorted.map((d, n) => {
    const fixed = layout.trees[d.date];
    const c = fixed ? { i: fixed[0], j: fixed[1] } : cands[next++];
    // a day without focus rests: moss and wildflowers, not a dead tree
    const fallow = d.bare || (d.sessions === 0 && d.date !== today);
    return {
      i: c.i,
      j: c.j,
      date: d.date,
      stage: fallow ? 0 : d.stage,
      glow: fallow ? 0 : d.glow,
      species: speciesOf(d, seed),
      withered: false,
      fallow,
      today: d.date === today,
      growth: d.growth,
      seed: hashStr(d.date) % 997,
      n: n + 1,
      dx: Math.round((hash2(c.i, c.j, seed + 21) - 0.5) * 8),
      dy: Math.round((hash2(c.j, c.i, seed + 22) - 0.5) * 3),
    };
  });

  // Land: sized by how many trees there are (the island always fits them in
  // its default spots) plus the rings bought with Expand. Where trees and
  // items stand never widens it: they can only be placed on land that exists.
  const used = new Set<string>([...reserved, ...plots.map(p => key(p.i, p.j))]);
  void progress;
  const last = cands[Math.min(cands.length, sorted.length) - 1];
  const maxD = Math.max(3.2, last ? Math.hypot(last.i, last.j) : 0);
  const coast = maxD + 1.4 + expansionsOf(layout);
  const tiles = new Map<string, TileKind>();
  const L = Math.ceil(coast + 2);
  for (let i = -L; i <= L; i++)
    for (let j = -L; j <= L; j++) {
      const k = key(i, j);
      const d = Math.hypot(i, j);
      if (used.has(k) || d <= coast + (hash2(i, j, seed + 1) - 0.5) * 1.6) tiles.set(k, 'grass');
    }
  // Fill single-tile notches so the coastline stays chunky, not ragged.
  for (let pass = 0; pass < 2; pass++)
    for (let i = -L; i <= L; i++)
      for (let j = -L; j <= L; j++) {
        if (tiles.has(key(i, j))) continue;
        const n = [key(i + 1, j), key(i - 1, j), key(i, j + 1), key(i, j - 1)].filter(x => tiles.has(x)).length;
        if (n >= 3) tiles.set(key(i, j), 'grass');
      }

  // Tile items repaint the ground.
  for (const it of placed) if (it.item === 'pond' || it.item === 'path') tiles.set(key(it.at![0], it.at![1]), it.item === 'pond' ? 'water' : 'path');
  // Sandy patches on free coast tiles.
  for (const [k, kind] of tiles) {
    if (kind !== 'grass' || used.has(k)) continue;
    const [i, j] = k.split(',').map(Number);
    if (Math.hypot(i, j) > maxD - 0.5 && hash2(i, j, seed + 7) > 0.86) tiles.set(k, 'sand');
  }

  // Props: the cabin, everything placed, then scattered decoration on free tiles.
  const props: Prop[] = [{ kind: 'cabin', i: 0, j: 0, seed: 1, dx: 0, dy: 0 }];
  const fenceAt = new Set(placed.filter(it => it.item === 'fence').map(it => key(it.at![0], it.at![1])));
  for (const it of placed) {
    const kind = ITEM_PROP[it.item];
    if (!kind) continue;
    const [i, j] = it.at!;
    // fences run along X unless their neighbours run along Y
    const seedN = kind === 'fence' ? (fenceAt.has(key(i, j - 1)) || fenceAt.has(key(i, j + 1))) && !(fenceAt.has(key(i - 1, j)) || fenceAt.has(key(i + 1, j))) ? 1 : 0 : hashStr(it.uid) % 997;
    props.push({ kind, i, j, seed: seedN, dx: 0, dy: 0, uid: it.uid, item: it.item });
  }
  const rand = mulberry32(seed);
  for (const [k, kind] of tiles) {
    if (used.has(k) || kind === 'water' || kind === 'path') continue;
    const [i, j] = k.split(',').map(Number);
    if (Math.hypot(i, j) < 1.5) continue; // the cabin's yard stays tidy
    const r = hash2(i, j, seed + 3);
    const dx = Math.round((rand() - 0.5) * 10);
    const dy = Math.round((rand() - 0.5) * 4);
    const s = Math.floor(rand() * 1000);
    if (kind === 'sand') {
      if (r < 0.25) props.push({ kind: 'rock', i, j, seed: s, dx, dy });
      continue;
    }
    if (r < 0.07) props.push({ kind: 'rock', i, j, seed: s, dx, dy });
    else if (r < 0.24) props.push({ kind: 'flowers', i, j, seed: s, dx, dy });
    else if (r < 0.4) props.push({ kind: 'tuft', i, j, seed: s, dx, dy });
    else if (r < 0.44) props.push({ kind: 'mushroom', i, j, seed: s, dx, dy });
    else if (r < 0.48) props.push({ kind: 'bush', i, j, seed: s, dx, dy });
  }

  // Bounds in world pixels.
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const k of tiles.keys()) {
    const [i, j] = k.split(',').map(Number);
    const sx = (i - j) * 16;
    const sy = (i + j) * 8;
    x0 = Math.min(x0, sx - 16);
    x1 = Math.max(x1, sx + 16);
    y0 = Math.min(y0, sy - 50);
    y1 = Math.max(y1, sy + 16 + SIDE + 14);
  }
  return { id: 'island', plots, props, tiles, bounds: { x0, y0, x1, y1 }, seed };
}

/** World pixel of a tile's centre. */
export function tileCenter(i: number, j: number) {
  return { x: (i - j) * 16, y: (i + j) * 8 + 8 };
}

/** Which tile a world pixel belongs to (exact partition of the plane). */
export function tileAt(x: number, y: number) {
  const a = (x + 0.5) / 16;
  const b = (y + 0.5) / 8;
  return { i: Math.floor((b + a) / 2), j: Math.floor((b - a) / 2) };
}

// ── Ground ───────────────────────────────────────────────────────────────────
/** Smooth value noise on a coarse lattice, for big soft grass patches. */
function vnoise(x: number, y: number, cell: number, seed: number) {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const fx = x / cell - gx;
  const fy = y / cell - gy;
  const s = (t: number) => t * t * (3 - 2 * t);
  const a = hash2(gx, gy, seed);
  const b = hash2(gx + 1, gy, seed);
  const c = hash2(gx, gy + 1, seed);
  const d = hash2(gx + 1, gy + 1, seed);
  return a + (b - a) * s(fx) + (c - a) * s(fy) + (a - b - c + d) * s(fx) * s(fy);
}

export interface Ground {
  buf: Buf;
  /** World pixel of the buffer's (0, 0). */
  ox: number;
  oy: number;
}

/**
 * Paint the island's ground (grass, sand, water, walls, the hanging underside,
 * plot soil and tree shadows) into one buffer. Trees and props are drawn on
 * top by the renderer, depth-sorted.
 */
export function paintGround(world: World): Ground {
  const { tiles, seed } = world;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const list: [number, number, TileKind][] = [];
  for (const [k, kind] of tiles) {
    const [i, j] = k.split(',').map(Number);
    list.push([i, j, kind]);
    const sx = (i - j) * 16;
    const sy = (i + j) * 8;
    x0 = Math.min(x0, sx - 17);
    x1 = Math.max(x1, sx + 17);
    y0 = Math.min(y0, sy - 2);
    y1 = Math.max(y1, sy + 16 + SIDE + 16 + (world.hang ?? 0));
  }
  const midX = (x0 + x1) / 2;
  const halfW = (x1 - x0) / 2;
  const ox = x0;
  const oy = y0;
  const buf = new Buf(x1 - x0 + 1, y1 - y0 + 1);
  const has = (i: number, j: number) => tiles.has(key(i, j));
  const kindAt = (i: number, j: number) => tiles.get(key(i, j));
  const put = (x: number, y: number, c: number) => buf.set(x - ox, y - oy, c);
  const get = (x: number, y: number) => buf.get(x - ox, y - oy);

  list.sort((a, b) => a[0] + a[1] - (b[0] + b[1]) || a[0] - b[0]);

  for (const [i, j, kind] of list) {
    const sx = (i - j) * 16;
    const sy = (i + j) * 8;
    // ── top face
    for (let y = sy; y < sy + 16; y++)
      for (let x = sx - 16; x < sx + 16; x++) {
        const t = tileAt(x, y);
        if (t.i !== i || t.j !== j) continue;
        let c = topColor(kind, x, y, i, j);
        if (kind === 'water') {
          // paper rim where the pond meets land, and a shaded bank under the back edge
          const other = (xx: number, yy: number) => {
            const t2 = tileAt(xx, yy);
            const k2 = kindAt(t2.i, t2.j);
            return k2 !== undefined && k2 !== 'water';
          };
          if (other(x - 1, y) || other(x + 1, y) || other(x, y + 1)) c = C.PAPER;
          else if (other(x, y - 1)) c = C.PAPER2;
          else if (other(x, y - 2)) c = C.PAPER3;
          else if (other(x, y - 3)) c = C.COBD;
        }
        put(x, y, c);
      }
    // back rim catches the light
    if (kind !== 'water') {
      for (let x = sx - 16; x < sx + 16; x++) {
        for (let y = sy; y < sy + 16; y++) {
          const t = tileAt(x, y);
          if (t.i !== i || t.j !== j) continue;
          const backL = x < sx && !has(i - 1, j);
          const backR = x >= sx && !has(i, j - 1);
          if (backL || backR) put(x, y, kind === 'grass' ? C.LIMEL : C.WHITE);
          break;
        }
      }
    }
    // ── walls where the island ends in front
    const faces: [boolean, number, number][] = [
      [!has(i, j + 1), sx - 16, sx - 1], // left face
      [!has(i + 1, j), sx, sx + 15], // right face
    ];
    faces.forEach(([open, xa, xb], f) => {
      if (!open) return;
      const left = f === 0;
      for (let x = xa; x <= xb; x++) {
        let edge = sy + 8;
        while (true) {
          const t = tileAt(x, edge + 1);
          if (t.i === i && t.j === j) edge++;
          else break;
        }
        const drip = 2 + Math.floor(hash2(x, 3, seed) * 3.2);
        const under = Math.floor(vnoise(x, 0, 7, seed + 5) * 9 + hash2(x, 9, seed) * 2) + Math.round((world.hang ?? 0) * Math.max(0, 1 - Math.abs(x - midX) / halfW));
        for (let d = 1; d <= SIDE + under; d++) {
          const y = edge + d;
          let c: number;
          if (d <= drip && kind !== 'sand' && kind !== 'water') c = d === drip ? C.TEAL : C.LIMED;
          else if (d <= SIDE) {
            c = left ? C.PAPER : C.PAPER2;
            const h = hash2(x, y, seed + 11);
            if (h < 0.09) c = left ? C.COBL : C.COB;
            else if (d === 7 && (x + y) % 2 === 0) c = left ? C.PAPER2 : C.PAPER3;
            if (d === SIDE) c = C.PAPER3;
          } else {
            // the hanging underside of a floating island
            const t = (d - SIDE) / Math.max(1, under);
            c = t > 0.7 ? C.COBD : left ? C.PAPER3 : C.COBD;
            if (t < 0.5 && hash2(x, y, seed + 2) < 0.25) c = C.PAPER3;
          }
          put(x, y, c);
        }
        // hanging vines on some columns
        if (kind === 'grass' && hash2(x, 77, seed) < 0.08) {
          const len = 4 + Math.floor(hash2(x, 78, seed) * 8);
          for (let d = 1; d <= len; d++) put(x, edge + d, d === len ? C.LIMEL : C.LIMED);
        }
      }
    });
  }

  // ── plot soil and tree shadows, painted onto the grass
  const shade = (x: number, y: number) => {
    const c = get(x, y);
    if (c && SHADE[c] !== undefined) put(x, y, SHADE[c]);
  };
  for (const p of world.plots) {
    const { x: cx, y: cy } = tileCenter(p.i, p.j);
    if (!p.fallow && (p.today || p.withered || p.stage === 0)) {
      const rx = 7;
      const ry = 3.5;
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const dx = (x + 0.5 - cx) / rx;
          const dy = (y + 0.5 - cy) / ry;
          const d = dx * dx + dy * dy;
          if (d > 1) continue;
          let c: number = p.withered ? C.PAPER2 : C.PAPER3;
          if (d > 0.7) c = p.withered ? C.PAPER3 : C.TEAL;
          else if (hash2(x, y, 5) < 0.12) c = p.withered ? C.PAPER : C.PAPER2;
          put(x, y, c);
        }
    }
    if (p.stage >= 2 && !p.withered && !p.fallow) {
      const rx = [0, 0, 6, 9, 12][p.stage];
      const ry = rx * 0.45;
      const scx = cx + Math.round(rx * 0.3);
      const scy = cy + 1;
      for (let y = Math.floor(scy - ry); y <= Math.ceil(scy + ry); y++)
        for (let x = Math.floor(scx - rx); x <= Math.ceil(scx + rx); x++) {
          const dx = (x + 0.5 - scx) / rx;
          const dy = (y + 0.5 - scy) / ry;
          const d = dx * dx + dy * dy;
          if (d > 1) continue;
          if (d > 0.65 && bayer(x, y) > 0.5) continue; // dithered penumbra
          const t = tileAt(x, y);
          if (kindAt(t.i, t.j) !== 'grass' && kindAt(t.i, t.j) !== 'path') continue;
          shade(x, y);
        }
    }
  }
  // cabin shadow
  if (has(0, 0)) {
    for (let y = 6; y < 20; y++)
      for (let x = 4; x < 26; x++) {
        const dx = (x - 14) / 11;
        const dy = (y - 13) / 6;
        if (dx * dx + dy * dy <= 1 && !(dx * dx + dy * dy > 0.7 && bayer(x, y) > 0.5)) shade(x, y);
      }
  }

  outline(buf);
  return { buf, ox, oy };
}

function topColor(kind: TileKind, x: number, y: number, i: number, j: number): number {
  if (kind === 'water') {
    const wave = Math.floor((x + Math.floor(y / 3) * 5) / 4) % 6 === 0 && y % 3 === 0;
    const glint = hash2(x, y, 41) < 0.012;
    return glint ? C.WHITE : wave ? C.COBL : (x + y) % 9 === 0 ? C.COBD : C.COB;
  }
  if (kind === 'sand') {
    const h = hash2(x, y, 13);
    return h < 0.1 ? C.COB : h < 0.16 ? C.COBL : (x + y) % 2 === 0 && hash2(x >> 2, y >> 1, 14) < 0.35 ? C.PAPER2 : C.PAPER;
  }
  // grass: soft lighter/darker patches, then tufts
  const n = vnoise(x, y * 2, 22, 3);
  const v = 0.48 + (n - 0.5) * 0.7;
  let c: number = v > 0.62 && bayer(x, y) < (v - 0.62) * 4 ? C.LIMEL : v < 0.34 && bayer(x, y) < (0.34 - v) * 4 ? C.LIMED : C.LIME;
  const h = hash2(x, y, 29);
  if (h < 0.035) c = C.LIMED;
  else if (h < 0.05 && hash2(x, y - 1, 29) >= 0.05) c = C.LIMEL;
  // tuft shapes: a dark 'v' with a light tip, a few per tile
  const tx = hash2(i, j, 51);
  const ty = hash2(j, i, 52);
  const cx = (i - j) * 16 + Math.round((tx - 0.5) * 16);
  const cy = (i + j) * 8 + 8 + Math.round((ty - 0.5) * 6);
  if ((x === cx - 1 || x === cx + 1) && y === cy) c = C.LIMED;
  if (x === cx && y === cy + 1) c = C.LIMED;
  if (x === cx && y === cy) c = C.LIMEL;
  if (kind === 'path') {
    // three stepping stones across the tile
    for (const [sx, sy] of [
      [-6, 3],
      [0, 0],
      [6, -3],
    ]) {
      const scx = (i - j) * 16 + sx;
      const scy = (i + j) * 8 + 8 + sy;
      const dx = (x + 0.5 - scx) / 3.4;
      const dy = (y + 0.5 - scy) / 1.8;
      const d = dx * dx + dy * dy;
      if (d <= 1) return dy > 0.3 || dx > 0.6 ? C.PAPER2 : C.PAPER;
      if (d <= 1.5 && dy > 0) return C.PAPER3;
    }
  }
  return c;
}

/** All sprite-bearing things, sorted back to front. */
export interface Drawable {
  kind: 'tree' | 'prop';
  /** World pixel of the anchor (ground point). */
  x: number;
  y: number;
  /** Draw-order key when it isn't y: big props sort by their front edge. */
  depth?: number;
  plot?: Plot;
  prop?: Prop;
}

export function drawables(world: World): Drawable[] {
  const out: Drawable[] = [];
  for (const p of world.plots) {
    const c = tileCenter(p.i, p.j);
    out.push({ kind: 'tree', x: c.x + p.dx, y: c.y + 1 + p.dy, plot: p });
  }
  for (const pr of world.props) {
    const c = tileCenter(pr.i, pr.j);
    // Buildings stand centred on their tile (their anchor is the footprint's
    // centre) but are drawn after anything behind their front edge.
    const big = pr.kind === 'cabin' || pr.kind === 'gate' || pr.kind === 'well';
    if (big) out.push({ kind: 'prop', x: c.x, y: c.y, depth: c.y + 8, prop: pr });
    else out.push({ kind: 'prop', x: c.x + pr.dx, y: c.y + pr.dy, prop: pr });
  }
  out.sort((a, b) => (a.depth ?? a.y) - (b.depth ?? b.y) || a.x - b.x);
  return out;
}

export { SPECIES };

// ── Dioramas & flat composition (cards, previews, icons) ─────────────────────

export function propSprite(p: Prop): Buf {
  switch (p.kind) {
    case 'cabin': return drawCabin();
    case 'lantern': return drawLantern();
    case 'gate': return drawGate();
    case 'bench': return drawBench();
    case 'sign': return drawSign();
    case 'well': return drawWell();
    case 'fence': return drawFence(p.seed ? 'y' : 'x');
    case 'rock': return drawRock(p.seed);
    case 'flowers': return drawFlowers(p.seed);
    case 'tuft': return drawTuft(p.seed);
    case 'mushroom': return drawMushroom();
    case 'bush': return drawBush(p.seed);
    case 'chair': return drawChair();
    case 'crane': return drawCrane();
    case 'mailbox': return drawMailbox();
    case 'flag': return drawFlag();
    case 'sapling': return drawSapling();
  }
}

export function plotSprite(p: Plot): Buf {
  return drawTree({ species: p.species, stage: p.stage, glow: p.glow, withered: p.withered, fallow: p.fallow, seed: p.seed, growth: p.growth });
}

/**
 * The grove: today's plot alone on a floating chunk, for watching it grow
 * during a session. `growth` is continuous (0–4).
 */
export function buildGrove(day: DayInput, seedStr: string, growth: number): World {
  const w = buildDiorama(day, seedStr, true);
  w.id = 'grove';
  w.plots[0].growth = growth;
  w.plots[0].stage = Math.floor(growth);
  w.plots[0].withered = false;
  // keep the corners low so nothing competes with the tree
  w.props = w.props.filter(p => p.kind !== 'bush');
  w.bounds = { x0: -50, y0: -58, x1: 50, y1: 56 };
  return w;
}

/** A 3×3 floating chunk of island with one day's tree on it — the card art. */
export function buildDiorama(day: DayInput, seedStr: string, today = false, size: 1 | 3 = 3): World {
  const seed = hashStr(seedStr || 'focusforest');
  const fallow = day.bare || (day.sessions === 0 && !today);
  const plot: Plot = {
    i: 0,
    j: 0,
    date: day.date,
    stage: fallow ? 0 : day.stage,
    glow: fallow ? 0 : day.glow,
    species: speciesOf(day, seed),
    withered: false,
    fallow,
    today,
    // today's card shows the tree exactly as far as it has grown
    growth: !fallow && day.growth !== undefined ? Math.min(4, Math.max(0.35, day.growth)) : undefined,
    seed: hashStr(day.date) % 997,
    n: 1,
    dx: 0,
    dy: 0,
  };
  const tiles = new Map<string, TileKind>();
  const r = size === 1 ? 0 : 1;
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) tiles.set(key(i, j), 'grass');
  const h = hashStr(day.date);
  const props: Prop[] = size === 1 ? [] : [
    { kind: h % 2 ? 'flowers' : 'tuft', i: 1, j: -1, seed: h % 97, dx: 0, dy: 0 },
    { kind: 'rock', i: -1, j: 1, seed: h % 89, dx: 2, dy: 0 },
    { kind: h % 3 ? 'tuft' : 'mushroom', i: 1, j: 1, seed: h % 83, dx: -3, dy: -1 },
    { kind: 'bush', i: -1, j: -1, seed: h % 79, dx: 0, dy: 0 },
  ];
  return { id: 'diorama', plots: [plot], props, tiles, bounds: { x0: -48, y0: -40, x1: 48, y1: 48 + SIDE + 14 }, seed };
}

/** Flatten a world (ground + objects) into one buffer. */
export function composeScene(world: World, pad = 0): { buf: Buf; ox: number; oy: number } {
  const g = paintGround(world);
  const items = drawables(world).map(d => {
    const s = d.kind === 'tree' ? plotSprite(d.plot!) : propSprite(d.prop!);
    return { s, x: d.x - s.ax, y: d.y - s.ay };
  });
  let x0 = g.ox;
  let y0 = g.oy;
  let x1 = g.ox + g.buf.w;
  let y1 = g.oy + g.buf.h;
  for (const it of items) {
    x0 = Math.min(x0, it.x);
    y0 = Math.min(y0, it.y);
    x1 = Math.max(x1, it.x + it.s.w);
    y1 = Math.max(y1, it.y + it.s.h);
  }
  x0 -= pad;
  y0 -= pad;
  const buf = new Buf(x1 - x0 + pad, y1 - y0 + pad);
  buf.blit(g.buf, g.ox - x0, g.oy - y0);
  for (const it of items) buf.blit(it.s, it.x - x0, it.y - y0);
  // crop transparent rows/cols
  return { buf: trim(buf), ox: x0, oy: y0 };
}

function trim(b: Buf): Buf {
  let x0 = b.w, y0 = b.h, x1 = -1, y1 = -1;
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++)
      if (b.px[y * b.w + x]) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) return b;
  const out = new Buf(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.px[(y - y0) * out.w + (x - x0)] = b.px[y * b.w + x];
  return out;
}

/** A small picture of a shop item: its prop, or a tile for paths and water. */
export function itemSprite(item: ItemId): Buf {
  const kind = ITEM_PROP[item];
  if (kind) return propSprite({ kind, i: 0, j: 0, seed: kind === 'fence' ? 0 : 7, dx: 0, dy: 0 });
  const b = new Buf(34, 19);
  for (let y = 0; y < 17; y++)
    for (let x = 0; x < 32; x++) {
      const t = tileAt(x - 16, y);
      if (t.i !== 0 || t.j !== 0) continue;
      const water = item === 'pond';
      const c = water ? (y < 6 ? C.COBL : y > 12 ? C.COBD : C.COB) : (x + y) % 7 === 0 ? C.PAPER3 : y < 6 ? C.PAPER : C.PAPER2;
      b.set(x + 1, y + 1, c);
    }
  outline(b);
  b.ax = 17;
  b.ay = 10;
  return b;
}
